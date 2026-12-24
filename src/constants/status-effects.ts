import { accessChoiceRegisterIndex, accessCurrentLoopChar, accessCurrentLoopTile, accessCurrentTurnChar, accessEffectOwnerChar, accessEffectReg, accessEffNumVals, accessEffStrVals, accessFullCharList, accessItemReg, accessMovementsRemainingReg, accessNumValueReg, accessRngRangeRegisterVal } from "../helpers/action-utils/action-register-access"
import { computeEffectiveValue_income } from "../helpers/action-utils/action-value-effects"
import { chList_alive, chList_notThisTurn, chList_onTile, chList_withinDist, chListTemplate_aliveNearToChar, chListTemplate_aliveOnCharsTile, tlList_dance, tlList_inDimension } from "../helpers/action-utils/list-filters"
import { runAction_card, runAction_cleanseEffect, runAction_overlay, runAction_damage, runAction_effect_ACYCLIC, runAction_endTurn, runAction_heal, runAction_ifElse_chance, runAction_ifElse_condition, runAction_loadReg_rollRangeRng, runAction_loopGen_charList, runAction_message, runAction_randomItemUse_ACYCLIC, runAction_sound, runAction_teleport, runAction_waitSeconds, runAction_loadReg_movementsRemainingUpdate, runAction_itemEditRegs, runAction_printToConsole, runAction_killPlayer, runAction_loopGen_number, runAction_loadReg_newItem_ACYCLIC, runAction_editCharItems, runAction_loopGen_tileList, runAction_tileTypeUpdate, runAction_tileReactivityUpdate, runAction_loadActionsToRunInstantly, runAction_music, runAction_dialogueLine, runAction_dialogueClose, runAction_itemDrop, runAction_loadReg_numValueReg, runAction_effectFromWeightedPoolItem_ACYCLIC, runAction_money, runAction_alert, runAction_effectUpdateRegValue, runAction_choice } from "../helpers/actions"
import { charHasEffect_ACYCLIC, charMaxHP, getCharFromRef, isCharAlive, isCharInDimension } from "../helpers/char-utils"
import { getTileDimension, getTileGlobalXPos } from "../helpers/map-utils"
import { randomNumberRange, randomSingleItemRefFromWeightedPool_ACYCLIC, randomWholeNumberRange, randomSingleElementFromWeightedList } from "../helpers/rng"
import { MapDimension, type StatusEffectType } from "../types/types"
import { IMMORTAL_MOVEMENT_CAP } from "./game-config"
import { tileUnitsToDist } from "./map-tile-layouts"
import { effectPool_negative, getFullItemPoolWithBalancedWeightings, getStreamlinedFullItemPoolWithRarityWeightings, tilePool_danceFloor } from "./weighted-pools"

// Definition of all Status Effects available. 
// Effects starting with t_ are Templates, which have re-usable behaviours that can be customised through reg values
// Effects starting with b_ are specific to Bots, usually controlling their unique behaviours
// Effects starting with j_ are for Jobs, giving them more flexibility in their gimmicks
export const STATUS_EFFECT_TYPES = {

    no_effect: {
        ref: "no_effect", category: "other", info: {name: "Null Effect", description: "Only for error handling.", quip: "Hi"},
        unique: true, uncurable: true, hidden: true, persistThroughDeath: true, regs: {},
    },

    // Some rules
    // actionsOnEffectGain: Will run instantly even if not the character's turn, needs to ensure actions are targetted accordingly
    // actionsOnTurnStart: Always runs at start of turn. Will NOT run on turn that the effect is gained.
    // actionsOnMovement: Runs every movement during that characters turn. Will NOT run on movements outside of their turn.
    // actionsOnTurnEnd: Will not run if character is dead, unless the runEndTurnWhilstDead flag is set
    // actionsOnEffectEnd: Will run instantly the moment the effect is removed, unless it is deleted silently using the specific action
    // actionsOnLastTurnWithEffect: Will only run if the effect ends on that player's turn, used for interactive actions such as messages to notify the user.

    // - POSITIVE -

    aegis: {
        ref: "aegis", category: "positive", info: {name: "?TRIACTIS[Aegis]",
        description: "Your effective ?HEALTH[Max Health] is doubled.",
        quip: "The doubling is computed after all +/- effects, and updates with changes to your ?HEALTH[Max Health]."},
        imgOverride: "shield",
        colourOverride: "#b7b4aa",
        regs: {},
        // No actions - presence is used by computeEffectiveValue_maxHealth
    },


    agamotto: {
        ref: "agamotto", category: "positive", info: {name: "?HSHRINE[Time Loop]",
        description: "You will gain another ?TURN[Turn] after this one."},
        persistThroughDeath: true,
        uncurable: true,
        unique: true,
        imgOverride: "clock",
        colourOverride: "#4d7a3a",
        regs: {},
        // No actions - only used to prevent Item recast
    },

    blood_money: {
        ref: "blood_money", category: "positive", info: {name: "?DEEPRED[Blood Money]",
        description: "Whenever you take ?DMG[Damage], you will gain ?MONEY[Money] equal to $nreg_mult times the amount of ?HEALTH[Health lost]*.",
        quip: "*For example, if you take ?DMG[999 Damage] but you were only on ?HEALTH[10 Health], it will only count the ?DMG[10 Damage]."},
        imgOverride: "dollar",
        colourOverride: "#6d2316",
        persistThroughDeath: true,
        regs: {
            numRegs: {mult: 3}
        },
        // No actions - presence is used by runAction_damage
    },

    bottled_chaos: {
        ref: "bottled_chaos", category: "positive", info: {name: "?BOTTLE[Bottled Chaos]",
        description: "Whenever you use an Item, cast an extra ?YOGG[TRUE random], non-?UNIQUE[Unique], ?CORRUPT[Corrupted] Item.", 
        quip: "Yes, you can stack it."},
        imgOverride: "shock",
        colourOverride: "#d11b57",
        regs: {},
        actionsOnItemUse: [
            () => runAction_randomItemUse_ACYCLIC(accessCurrentTurnChar(), true, getFullItemPoolWithBalancedWeightings(true, true)),
            () => runAction_waitSeconds(0.5),
        ]
    },

    chaos_the_clown: {
        ref: "chaos_the_clown", category: "positive", info: {name: "?UNCOMMON[Chaos the Clown]",
        description: "Rerolls in ?SHOP[Turn Shops] are ?MONEY[free]."},
        colourOverride: "#ffffff",
        uncurable: true,
        unique: true,
        uniqueStacking: true,
        persistThroughDeath: true,
        regs: {},
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    dangersense: {
        ref: "dangersense", category: "positive", info: {name: "?TRAP[Dangersense]",
        description: "Highlights all Tiles with dangerous ?TRAP[Traps]."},
        imgOverride: "exclamation_mark",
        colourOverride: "#fb691d",
        regs: {},
        actionsOnEffectGain: [
            () => runAction_tileReactivityUpdate(), // Makes them actually appear
        ]
        // No actions - handled in MapTile.svelte
    },

    dice_cutout: {
        ref: "dice_cutout", category: "positive", info: {name: "Dice Cut-out",
        description: "?MOVEMULT[+$nreg_increase Movement Multiplier] per unused Dice slot."},
        imgOverride: "dice",
        colourOverride: "#aecfa1",
        regs: {
            numRegs: {increase: 0.1}
        },
        // No actions - presence is used by computeEffectiveBoolean_movementMultiplier
    },

    dimension_effects_end: {
        ref: "dimension_effects_end", category: "positive", info: {name: "?END[The End]",
        description: "?COSMIC[^2/3] ?MOVE[Turn Movement]. Total ?MOVE[Turn Movement] has a minimum value of 1.\nYou cannot be ?CHAOS[teleported or displaced] outside of your own ?MOVE[Turn Movement].\nAt the ?TURN[start of each Turn], choose a ?RAINBOW[Finality]."},
        colourOverride: "#ae99b0",
        imgOverride: "end_icon",
        unique: true,
        uncurable: true,
        persistThroughDeath: true,
        regs: {},
        actionsOnTurnStart: [
            // Finalities
            () => runAction_sound("death_bell", 0.1, 3),
            () => runAction_choice("Choose a ?RAINBOW[Finality].", [
                // 0
                "?LOKI[--- Longevity ---]\n" + 
                "Gain ?MOVEMULT[+1 Movement Multiplier] for ?TURN[this Turn].\n" + 
                "?OHEAL[Overheal HP] equal to ?ORANGE[X]?BLUE[%] of your ?HEALTH[Max Health], " + 
                "where ?ORANGE[X]?BLUE[%] = ?HEALTH[Max Health] / ?HEALTH[Current Health].\n",
                
                // 1
                "?BSHRINE[--- Resolve ---]\n" + 
                "Reduce incoming ?DMG[Damage] by ?DMG[5] (min. 1) for ?TURN[this Turn].\n" + 
                "Gain a ?OHEAL[permanent] stack of ?DEW[Evolution], giving ?HEALTH[+1 Max Health] and ?MOVE[+5% Turn Movement].",

                // 2
                "?GOLDEN[--- Prosperity ---]\n" + 
                "Greatly increase the odds of rarer ?RARE[Items] appearing in the ?SHOP[Turn Shop] for ?TURN[this Turn].\n" + 
                "+?MONEY[$40] (affected by ?MONEY[Income] Bonuses).",

                // 3
                "?BRIGHT[--- Patience ---]\n" + 
                "?TURN[End this Turn early].\n" + 
                "Gain the ?RESULT[2nd effect] of all 3 other choices (?OHEAL[Overheal], ?DEW[Evolution], and ?MONEY[Money]).",
            ]),
            () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 0, 1, 5),
            // Longevity
                () => runAction_loadActionsToRunInstantly([
                    () => runAction_sound("heal", 0.8, 0.7),
                    () => runAction_effect_ACYCLIC(
                        accessCurrentTurnChar(), 
                        "t_movement_multiplier_increase_flat",
                        {
                            name: "?RAINBOW[Finality] of ?LOKI[Longevity]",
                            imgOverride: "tree",
                            colourOverride: "#5da85f",
                            uncurable: true,
                        }, {
                            numRegs: {increase: 1}
                        },
                        1,
                        false
                    ),
                    () => runAction_heal(
                        accessCurrentTurnChar(), 
                        charMaxHP(accessCurrentTurnChar()) * charMaxHP(accessCurrentTurnChar()) / accessCurrentTurnChar().currentHealth,
                        true
                    ),
                ]),
            // Else...
                () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 1, 1, 3),
                // Resolve
                    () => runAction_loadActionsToRunInstantly([
                        () => runAction_sound("sparkle", 0.8, 1.5),
                        () => runAction_sound("block", 0.6, 1.2),
                        () => runAction_effect_ACYCLIC(
                            accessCurrentTurnChar(), 
                            "t_damage_reduction_flat", 
                            {
                                name: "?RAINBOW[Finality] of ?BSHRINE[Resolve]",
                                imgOverride: "shield",
                                colourOverride: "#6c3325",
                                uncurable: true,
                            }, {
                                numRegs: {damageReduction: 5}
                            }, 
                            1,
                            false
                        ),
                        () => runAction_ifElse_condition(!charHasEffect_ACYCLIC(accessCurrentTurnChar(), "evolution"), 1, 1),
                        // TRUE v
                            // Give evolution if char somehow doesn't have it
                            () => runAction_effect_ACYCLIC(accessCurrentTurnChar(), "evolution", {}, {}, -1, true),
                        // FALSE v
                            () => runAction_effectUpdateRegValue( // Update Regs
                                accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0], 
                                {numRegs: {
                                    increase: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.numRegs?.increase ?? 0.05) + 0.05,
                                    health: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.numRegs?.health ?? 1) + 1
                                }}
                            ),
                    ]),
                // Else...
                    () => runAction_ifElse_condition(accessChoiceRegisterIndex() === 2, 1, 1),
                    // Prosperity
                        () => runAction_loadActionsToRunInstantly([
                            () => runAction_sound("spark", 0.3, 0.6),
                            () => runAction_effect_ACYCLIC(
                                accessCurrentTurnChar(), 
                                "t_turn_shop_streamline_factor_increase", 
                                {
                                    name: "?RAINBOW[Finality] of ?GOLDEN[Prosperity]",
                                    imgOverride: "stars",
                                    colourOverride: "#d8d68c",
                                    uncurable: true,
                                    hidden: false,
                                }, {
                                    numRegs: {increase: 4}
                                }, 
                                1,
                                false
                            ),
                            () => runAction_money(accessCurrentTurnChar(), computeEffectiveValue_income(40, accessCurrentTurnChar()))
                        ]),
                    // Else Patience
                        () => runAction_loadActionsToRunInstantly([
                            () => runAction_sound("blessing", 0.2, 0.4),
                            () => runAction_sound("mult", 0.3, 0.5),
                            () => runAction_money(accessCurrentTurnChar(), computeEffectiveValue_income(40, accessCurrentTurnChar())),
                            () => runAction_heal(
                                accessCurrentTurnChar(), 
                                charMaxHP(accessCurrentTurnChar()) * charMaxHP(accessCurrentTurnChar()) / accessCurrentTurnChar().currentHealth,
                                true
                            ),
                            () => runAction_ifElse_condition(!charHasEffect_ACYCLIC(accessCurrentTurnChar(), "evolution"), 1, 1),
                            // TRUE v
                                // Give evolution if char somehow doesn't have it
                                () => runAction_effect_ACYCLIC(accessCurrentTurnChar(), "evolution", {}, {}, -1, true),
                            // FALSE v
                                () => runAction_effectUpdateRegValue( // Update Regs
                                    accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0], 
                                    {numRegs: {
                                        increase: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.numRegs?.increase ?? 0.05) + 0.05,
                                        health: (accessCurrentTurnChar().statusEffects.filter(e => e.type.ref === "evolution")[0].type.regs.numRegs?.health ?? 1) + 1
                                    }}
                                ),
                            () => runAction_endTurn(),
                        ]),
            () => runAction_waitSeconds(0.2),
        ]
        // Movement handled in computeEffectiveValue_movement
    },

    evolution: {
        ref: "evolution", category: "positive", info: {name: "?DEW[Evolution]",
        description: "?MOVE[+$nreg_increase% Turn Movement] and ?HEALTH[+$nreg_health Max Health]."},
        imgOverride: "up_arrow",
        colourOverride: "#a9d168",
        uncurable: true,
        unique: true,
        persistThroughDeath: true,
        regs: {
            numRegs: {increase: 0.05, health: 1},
            strRegs: {allTiles: "."} // Tracks tiles that have already triggered
        },
        // Does not actually give the maxHealth, that is given by the tile. This only does the movement and shows the health given
        // No actions - presence is used by computeEffectiveBoolean_movement
    },

    groundwork: {
        ref: "groundwork", category: "positive", info: {name: "?BRIGHT[Groundwork]",
        description: "Each Tile Movement has only a ?CHANCE[66% Chance] to consume ?MOVE[Remaining Movement].",
        quip: "It's only worded like this to avoid the ?CHANCE[Murphy's Law] combo."},
        unique: true,
        uniqueStacking: true,
        imgOverride: "shoe",
        colourOverride: "#e3b541",
        regs: {}, // Unique-stacking effect so reg changes is risky
        // No actions - handled in runAction_move
    },

    growth_nectar: {
        ref: "growth_nectar", category: "positive", info: {name: "?DEW[Growth Nectar]",
        description: "?MOVEMULT[+$nreg_increase Movement Multiplier] per Positive Effect that you have.",
        quip: "Does not count ?GTURN[Global Effects]. The ?DEW[Growth Nectar] Effect DOES count."},
        imgOverride: "plant",
        colourOverride: "#b0ea52",
        regs: {
            numRegs: {increase: 0.15}
        },
        // No actions - presence is used by computeEffectiveBoolean_movementMultiplier
    },

    immortality: {
        ref: "immortality", category: "positive", info: {name: "?LIME[Immortality]",
        description: "Block ALL incoming ?DMG[Damage].", 
        quip: "Whilst active, total ?MOVE[Turn Movement] is capped at " + IMMORTAL_MOVEMENT_CAP + ". Trust me, the game was way too broken without this."},
        imgOverride: "immortal",
        colourOverride: "#95ff14",
        regs: {},
        // No actions - presence is used by computeEffectiveBoolean_damageBlock
    },

    j_charity_runner: {
        ref: "j_charity_runner", category: "positive", info: {name: "Charity Runner",
        description: "Gain ?MONEY[$0.20] on each movement.",
        quip: "Affected by ?GOLDEN[Income Bonuses]."},
        imgOverride: "dollar",
        hidden: true,
        uncurable: true,
        unique: true,
        persistThroughDeath: true,
        regs: {},
        actionsOnMovement: [
            () => runAction_money(accessCurrentTurnChar(), computeEffectiveValue_income(0.2, accessCurrentTurnChar()))
        ]
    },

    j_item_tester: {
        ref: "j_charity_runner", category: "positive", info: {name: "Item Tester",
        description: "?MONEY[$7.50] whenever you use an ?RARE[Item].",
        quip: "Affected by ?GOLDEN[Income Bonuses]."},
        imgOverride: "dollar",
        hidden: true,
        uncurable: true,
        unique: true,
        persistThroughDeath: true,
        regs: {},
        actionsOnItemUse: [
            () => runAction_money(accessCurrentTurnChar(), computeEffectiveValue_income(7.5, accessCurrentTurnChar()))
        ]
    },
    
    juggernaut: {
        ref: "juggernaut", category: "positive", info: {name: "?METAL[Unstoppable]",
        description: "Deal ?DMG[$nreg_damage Damage] to any character on Tiles that you pass whilst ?MOVE[moving].",
        quip: "?DEEPRED[\"I'm gonna rip you in half now.\"]"},
        imgOverride: "strong",
        colourOverride: "#768597",
        regs: {
            numRegs: {damage: 10}
        },
        actionsOnMovement: [
            () => runAction_ifElse_condition(chListTemplate_aliveOnCharsTile(accessCurrentTurnChar()).length > 0, 3), // Check if there are others on the Tile
            // TRUE v
                () => runAction_sound("tungsten", 0.7, randomNumberRange(2, 3)),
                () => runAction_loopGen_charList(chListTemplate_aliveOnCharsTile(accessCurrentTurnChar()), 1),
                // LOOP v
                    () => runAction_damage(accessCurrentTurnChar(), accessCurrentLoopChar(), accessEffNumVals().damage ?? 10, "$name was ?DEEPRED[flattened] by $culprit."),
        ]
    },

    modulus: {
        ref: "modulus", category: "positive", info: {name: "Modulus",
        description: "?MOVE[Turn Movement] is guaranteed to be positive through use of its absolute value.",
        quip: "Takes priority over all other ?MOVE[Movement]-based effects, including limits."},
        regs: {},
        // No actions - handled in computeEffectiveValue_movement
    },

    parry: {
        ref: "parry", category: "positive", info: {name: "?HELL[Parry]",
        description: "Upon taking ?DMG[Damage] from an ?RARE[Item] or ?TRAP[Trap] cast by another character, you will perfectly ?HELL[Parry] it and cause them to take the ?DMG[Damage] instead.",
        quip: "This will not do anything whilst ?GOLDEN[Soulbond] is active. There are also other niche exceptions, including ?DMG[AoE Damage] and already ?HELL[Parried] attacks."},
        colourOverride: "#9c1e08",
        unique: true,
        uniqueStacking: true,
        regs: {},
        // No actions - presence is used by runAction_damage
    },

    pirate_token: {
        ref: "pirate_token", category: "positive", info: {name: "?GOLDEN[Pirate Token]",
        description: "Everything in your ?SHOP[Turn Shops] is ?MONEY[free]."},
        colourOverride: "#edce91",
        uncurable: true,
        unique: true,
        uniqueStacking: true,
        persistThroughDeath: true,
        regs: {},
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    reborn: {
        ref: "reborn", category: "positive", info: {name: "?DANCE[Reborn]",
        description: "?MOVE[+50% Turn Movement], ?GOLDEN[+50% Money Earned]. Your Dice have ?TURN[+5 Durability]."},
        imgOverride: "reborn",
        colourOverride: "#e4dbc3",
        uncurable: true,
        persistThroughDeath: true,
        regs: {},
        // No actions - presence used in various spots
    },

    shop_d6_tag: {
        ref: "shop_d6_tag", category: "positive", info: {name: "D6 Tag",
        description: "?SHOP[Turn Shops] will have triple the frequency of Dice."},
        colourOverride: "#ffffff",
        imgOverride: "dice",
        uncurable: true,
        unique: true,
        uniqueStacking: true,
        persistThroughDeath: true,
        regs: {},
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    t_block_next_damage: {
        ref: "t_block_next_damage", category: "positive", info: {name: "Damage Block",
        description: "Block the next source of incoming ?DMG[Damage] once."},
        imgOverride: "immortal",
        regs: {},
        // No actions - presence is used by computeEffectiveBoolean_damageBlock
    },

    t_bonus_dice_durability: {
        ref: "t_bonus_dice_durability", category: "positive", info: {name: "Bonus Dice Durability",
        description: "Equipping a Dice gives it +$nreg_increase extra Durability."},
        imgOverride: "dice",
        regs: {
            numRegs: {increase: 1},
        },
        // No actions - handled in editCharacterDiceList
    },

    t_cant_overtake: {
        ref: "t_cant_overtake", category: "positive", info: {name: "Big Boned",
        description: "Other characters cannot overtake you. They are blocked from moving onto the Tile you are standing on."},
        imgOverride: "big_boned",
        regs: {},
        // No actions - presence is used by runAction_move
    },

    t_chance_to_block_damage: {
        ref: "t_chance_to_block_damage", category: "positive", info: {name: "Damage Block Chance",
        description: "?CHANCE[$nreg_chance% Chance] to block incoming ?DMG[Damage].", 
        quip: "Whilst active, total ?MOVE[Turn Movement] is capped at " + IMMORTAL_MOVEMENT_CAP + ". Trust me, the game was way too broken without this."},
        imgOverride: "shield",
        regs: {
            numRegs: {chance: 0.1}
        },
        // No actions - presence is used by computeEffectiveBoolean_damageBlock
    },

    t_damage_fixed_to_others_on_turn_end: {
        ref: "t_damage_fixed_to_others_on_turn_end", category: "positive", info: {name: "?FIRE[Inferno]",
        description: "Deal ?DMG[$nreg_damage AoE Damage] to all other characters within ?DIST[$nreg_radius ETu] of you at the ?TURN[end of your Turn]."},
        imgOverride: "flame",
        colourOverride: "#ffc4a3",
        regs: {
            strRegs: {damageMessage: "$name was ?DEEPRED[torched] by $culprit.", sfx: "damage_taken"},
            numRegs: {damage: 1, radius: 8},
        },
        actionsOnTurnEnd: [
            () => runAction_loopGen_charList(chListTemplate_aliveNearToChar(accessCurrentTurnChar(), tileUnitsToDist(accessEffNumVals().radius) + 10, false), 1),
            // LOOP v
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentLoopChar(), accessEffNumVals().damage, accessEffStrVals().damageMessage, {sfx: accessEffStrVals().sfx, vol: 0.2}, false, false),
        ]
    },

    t_damage_inflicted_increase_flat: {
        ref: "t_damage_inflicted_increase_flat", category: "positive", info: {name: "Dealt Damage Increase",
        description: "Increase all dealt ?DMG[Damage] to others during ?TURN[your Turn] by $nreg_damageIncrease."},
        imgOverride: "sword",
        regs: {
            numRegs: {damageIncrease: 2}
        },
        // No actions - presence is used by computeEffectiveValue_damage
    },

    t_damage_inflicted_increase_modifier: {
        ref: "t_damage_inflicted_increase_flat", category: "positive", info: {name: "Dealt Damage Increase",
        description: "Increase all dealt ?DMG[Damage] to others during ?TURN[your Turn] by $nreg_percentDamageIncrease%."},
        imgOverride: "sword",
        regs: {
            numRegs: {percentDamageIncrease: 0.25}
        },
        // No actions - presence is used by computeEffectiveValue_damage
    },

    t_damage_reduction_flat: {
        ref: "t_damage_reduction_flat", category: "positive", info: {name: "Damage Reduction",
        description: "Reduce all incoming ?DMG[Damage] by $nreg_damageReduction (but still take a minimum of ?DMG[1 Damage])."},
        imgOverride: "shield",
        regs: {
            numRegs: {damageReduction: 1}
        },
        // No actions - presence is used by computeEffectiveValue_damage
    },

    t_damage_reduction_modifier: {
        ref: "t_damage_reduction_modifier", category: "positive", info: {name: "Proportional Damage Reduction",
        description: "Reduce all incoming ?DMG[Damage] by $nreg_percentDamageReduction% (but still take a minimum of ?DMG[1 Damage])."},
        imgOverride: "shield",
        regs: {
            numRegs: {percentDamageReduction: 0.2}
        },
        // No actions - presence is used by computeEffectiveValue_damage
    },

    t_heal_on_movement: {
        ref: "t_heal_on_movement", category: "positive", info: {name: "Healing Steps",
        description: "?CHANCE[$nreg_chance% Chance] to ?HEAL[Heal $nreg_heal Health] on each ?MOVE[Movement]."},
        imgOverride: "plus",
        regs: {
            strRegs: {sfx: "heal"},
            numRegs: {heal: 1, chance: 0.4},
        },
        actionsOnMovement: [
            () => runAction_ifElse_condition(accessCurrentTurnChar().currentHealth < charMaxHP(), 3),
            // TRUE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), accessEffNumVals().chance, 2),
                // TRUE v
                    () => runAction_sound(accessEffStrVals().sfx, randomNumberRange(0.4, 0.6), randomNumberRange(0.7, 1.3)),
                    () => runAction_heal(accessCurrentTurnChar(), accessEffNumVals().heal)
        ]
    },

    t_heal_fixed_on_turn_end: {
        ref: "t_heal_fixed_on_turn_end", category: "positive", info: {name: "Regeneration",
        description: "?HEAL[Heal $nreg_heal Health] at the ?TURN[end of your turn]."},
        imgOverride: "plus",
        regs: {
            strRegs: {sfx: "heal"},
            numRegs: {heal: 1},
        },
        actionsOnTurnEnd: [
            () => runAction_sound(accessEffStrVals().sfx, 0.5, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentTurnChar(), accessEffNumVals().heal),
            () => runAction_message("You ?HEAL[Healed " + accessEffNumVals().heal + " Health] from " + accessEffectReg().type.info.name + "."),
        ]
    },

    t_heal_fixed_on_turn_start: {
        ref: "t_heal_fixed_on_turn_start", category: "positive", info: {name: "Regeneration",
        description: "?HEAL[Heal $nreg_heal Health] at the ?TURN[start of your turn]."},
        imgOverride: "plus",
        regs: {
            strRegs: {sfx: "heal"},
            numRegs: {heal: 1},
        },
        actionsOnTurnStart: [
            () => runAction_sound(accessEffStrVals().sfx, 0.5, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentTurnChar(), accessEffNumVals().heal),
            () => runAction_message("You ?HEAL[Healed " + accessEffNumVals().heal + " Health] from " + accessEffectReg().type.info.name + "."),
        ]
    },

    t_heal_fixed_on_turn_start_and_end: {
        ref: "t_heal_fixed_on_turn_start_and_end", category: "positive", info: {name: "Regeneration",
        description: "?HEAL[Heal $nreg_heal Health] at the ?TURN[start AND end of your turn]."},
        imgOverride: "plus",
        regs: {
            strRegs: {sfx: "heal"},
            numRegs: {heal: 1},
        },
        actionsOnTurnStart: [
            () => runAction_sound(accessEffStrVals().sfx, 0.3, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentTurnChar(), accessEffNumVals().heal),
        ],
        actionsOnTurnEnd: [
            () => runAction_sound(accessEffStrVals().sfx, 0.3, randomNumberRange(1, 1.2)),
            () => runAction_heal(accessCurrentTurnChar(), accessEffNumVals().heal),
        ]
    },

    t_healing_increase_modifier: {
        ref: "t_healing_increase_modifier", category: "positive", info: {name: "Increased Healing",
        description: "Increase all ?HEAL[Healing] and ?OHEAL[Overhealing] by $nreg_percentIncrease%."},
        imgOverride: "plus",
        regs: {
            numRegs: {percentIncrease: 0.3},
        },
        // No actions - handled in computeEffectiveValue_heal
    },

    t_income_increase_modifier: {
        ref: "t_income_increase_modifier", category: "positive", info: {name: "Income Bonus",
        description: "?MONEY[+$nreg_percentIncrease% Income] from your ?JOB[Job]."},
        imgOverride: "dollar",
        regs: {
            numRegs: {percentIncrease: 1},
        },
        // No actions - handled in computeEffectiveValue_income
    },

    t_item_streamlinedrandom_on_turn_start: {
        ref: "t_item_streamlinedrandom_on_turn_start", category: "positive", info: {name: "Items on Turn Start",
        description: "Gain $nreg_items random Items at the ?TURN[start of your turn]."},
        imgOverride: "bag",
        regs: {
            numRegs: {items: 1}
        },
        actionsOnTurnStart: [
            () => runAction_loopGen_number(accessEffNumVals().items ?? 1, 2),
            // LOOP v
                () => runAction_loadReg_newItem_ACYCLIC(randomSingleItemRefFromWeightedPool_ACYCLIC(getStreamlinedFullItemPoolWithRarityWeightings())),
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true),
            () => runAction_message("You have received some new Items."),
        ],
    },

    t_luck_increase: {
        ref: "t_luck_increase", category: "positive", info: {name: "Lucky",
        description: "All of your Dice have ?LUCK[+$nreg_luck Luck]."},
        imgOverride: "clover",
        regs: {
            numRegs: {luck: 1},
        },
        // No actions - handled in computeEffectiveValue_luck
    },

    t_max_health_increase: {
        ref: "t_max_health_increase", category: "positive", info: {name: "Increased Max Health",
        description: "Increase ?HEALTH[Max Health] by $nreg_increase."},
        imgOverride: "plus",
        regs: {
            numRegs: {increase: 1},
        },
    },

    t_money_on_effect_end: {
        ref: "t_money_on_effect_end", category: "positive", info: {name: "Investment",
        description: "When this effect expires, gain ?MONEY[$$nreg_money]."},
        colourOverride: "#aea55e",
        imgOverride: "dollar",
        regs: {
            numRegs: {money: 50}
        },
        actionsOnLastTurnWithEffect: [
            () => runAction_sound('money', 0.6, 1.3),
            () => runAction_money(accessCurrentTurnChar(), accessEffNumVals().money ?? 50),
            () => runAction_alert("$$$", {cols: ['#C6920A', '#FFF0A0', '#D4A017'], dir: 10})
        ]
    },

    t_movement_increase_flat: {
        ref: "t_movement_increase_flat", category: "positive", info: {name: "Increased Movement",
        description: "Increase total ?MOVE[Turn Movement] by $nreg_increase."},
        imgOverride: "right_arrow",
        regs: {
            numRegs: {increase: 1},
        },
        // No actions - handled in computeEffectiveValue_movement
    },

    t_movement_increase_modifier: {
        ref: "t_movement_increase_modifier", category: "positive", info: {name: "Increased Movement",
        description: "Increase total ?MOVE[Turn Movement] by $nreg_percentIncrease%."},
        imgOverride: "up_arrow",
        regs: {
            numRegs: {percentIncrease: 0.2},
        },
        // No actions - handled in computeEffectiveValue_movement
    },

    t_movement_multiplier_increase_flat: {
        ref: "t_movement_multiplier_increase_flat", category: "positive", info: {name: "Increased Movement Multiplier",
        description: "?MOVEMULT[+$nreg_increase Movement Multiplier] ?TURN[each Turn]."},
        imgOverride: "up_arrow",
        regs: {
            numRegs: {increase: 0.1},
        },
        // No actions - handled in computeEffectiveValue_movementMultiplier
    },

    t_turn_shop_streamline_factor_increase: {
        ref: "t_turn_shop_streamline_factor_increase", category: "positive", info: {name: "Rarer Items",
        description: "Increased chances of rarer ?RARE[Items]."},
        imgOverride: "clover",
        hidden: true, // The number is hard to explain so better to just keep it hidden
        uncurable: true,
        persistThroughDeath: true,
        regs: {
            numRegs: {increase: 0.15},
        },
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    voucher_antimatter: {
        ref: "voucher_antimatter", category: "positive", info: {name: "Antimatter",
        description: "+$nreg_increase Dice Equipped Limit."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {
            numRegs: {increase: 1},
        },
        // No actions - handled in computeEffectiveValue_diceEquippedLimit
    },

    voucher_hone: {
        ref: "voucher_hone", category: "positive", info: {name: "Hone",
        description: "Doubled frequency of Dice Modifiers."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {},
        // No actions - handled in computeEffectiveValue_modifierOdds
    },

    voucher_liquidation: {
        ref: "voucher_liquidation", category: "positive", info: {name: "Liquidation",
        description: "-$nreg_percentDecrease% ?SHOP[Shop] ?MONEY[prices]."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {
            numRegs: {percentDecrease: 0.15},
        },
        // No actions - handled in computeEffectiveValue_shopPrices
    },

    voucher_money_tree: {
        ref: "voucher_money_tree", category: "positive", info: {name: "Grabber",
        description: "+$nreg_increase% income from ?JOB[Jobs]."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {
            numRegs: {increase: 0.25},
        },
        // No actions - handled in computeEffectiveValue_income
    },

    voucher_observatory: {
        ref: "voucher_observatory", category: "positive", info: {name: "?COSMIC[Observatory]",
        description: "?MOVEMULT[+$nreg_increase Movement Multiplier] per held, non-equipped Dice."},
        imgOverride: "stars",
        colourOverride: "#ab69b7",
        // This one is better not hidden since the player should be reminded of the effect
        uncurable: true,
        persistThroughDeath: true, // Permanent
        regs: {
            numRegs: {increase: 0.2},
        },
        // No actions - handled in computeEffectiveValue_movementMultiplier
    },

    voucher_overstock: {
        ref: "voucher_overstock", category: "positive", info: {name: "Overstock",
        description: "+$nreg_increase ?SHOP[Shop] Items."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {
            numRegs: {increase: 2},
        },
        // No actions - handled in computeEffectiveValue_shopBonusItems
    },

    voucher_palette: {
        ref: "voucher_palette", category: "positive", info: {name: "Palette",
        description: "+$nreg_increase Items Held Limit."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {
            numRegs: {increase: 1},
        },
        // No actions - handled in computeEffectiveValue_itemsHeldLimit
    },

    voucher_reroll: {
        ref: "voucher_reroll", category: "positive", info: {name: "Reroll Glut",
        description: "+$nreg_increase ?SHOP[Shop] Rerolls."},
        imgOverride: "up_arrow",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true, // Permanent and hidden
        regs: {
            numRegs: {increase: 1},
        },
        // No actions - handled in computeEffectiveValue_shopRerolls
    },

    // - NEGATIVE -

    antiheal: {
        ref: "antiheal", category: "negative", info: {name: "?OHEAL[Antiheal]",
        description: "Disable all ?HEAL[Healing]."},
        colourOverride: "#355533",
        unique: true,
        uniqueStacking: true,
        regs: {},
        // No actions - handled in computeEffectiveValue_heal
    },

    bee_allergy: {
        ref: "bee_allergy", category: "negative", info: {name: "Bee Allergy",
        description: "You take ?DMG[x100 Damage] from bees."},
        imgOverride: "bee",
        colourOverride: "#d7d744",
        unique: true,
        regs: {},
        // No actions - presence is used in bee-related events
    },

    blindness: {
        ref: "blindness", category: "negative", info: {name: "Blindness",
        description: "You are blind."},
        imgOverride: "eye",
        unique: true,
        uniqueStacking: true,
        uncurable: true,
        regs: {
            strRegs: {colour: "#000000"}
        },
        actionsOnBeforeTurnStartTransition: [
            () => runAction_overlay("blindness", accessEffStrVals().colour, 1, 0, 0, 0, true),
        ]
    },

    bot_perishable: { // For bots
        ref: "bot_perishable", category: "negative", info: {name: "?DEEPRED[Limited Lifespan]",
        description: "When this effect expires, this ?METAL[Bot] will ?DEEPRED[die]. The death is unavoidable, and they will ?SPAWN[not Respawn]."},
        colourOverride: "#ffb2b2",
        imgOverride: "clock",
        persistThroughDeath: false,
        uncurable: true,
        unique: true,
        regs: {
            strRegs: {damageMessage: "$name's ?DEEPRED[time ran out]."}
        },
        actionsOnLastTurnWithEffect: [
            () => runAction_killPlayer(accessCurrentTurnChar(), accessCurrentTurnChar(), accessEffStrVals().damageMessage),
        ]
    },

    car_crash_chance: {
        ref: "car_crash_chance", category: "negative", info: {name: "Wreck Warning",
        description: "?CHANCE[$nreg_chance% Chance] to lose control of your car on each ?MOVE[Movement], losing all remaining ?MOVE[Turn Movement] and taking ?DMG[900 Damage]."},
        imgOverride: "shock",
        regs: {
            numRegs: {chance: 0.01},
        },
        actionsOnMovement: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), accessEffNumVals().chance, 7),
            // TRUE v
                () => runAction_sound("slip", 0.6, 0.6, true),
                () => runAction_sound("explosion", 1, 1.5, false),
                () => runAction_overlay("porschecrash", "#ff9900", 0.8, 10, 50, 1500),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 900, "$name ?DEEPRED[couldn't rewind].", undefined),
                () => runAction_message("You crashed your ?REDSTEEL[2023 Porsche 911 GT3 RS]. Somehow, you managed to survive the crash, but you've still lost your turn."),
                () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg(), false),
                () => runAction_endTurn(),
        ]
    },

    collapse: {
        // This works the same as t_damage_fixed_on_turn_end, but is a different effect to ensure its always only 1 turn long. Also its used in multiple sources.
        ref: "collapse", category: "negative", info: {name: "?COLLAPSE[Collapse]",
        description: "Take ?DMG[$nreg_damage Damage] at the ?TURN[end of this turn]."},
        imgOverride: "collapse",
        regs: {
            numRegs: {damage: 4},
        },
        actionsOnTurnEnd: [
            () => runAction_sound("char_died", 0.4, 3),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessEffNumVals().damage, "$name ?DEEPRED[succumbed to the void].", undefined),
        ]
    },

    collision_course: {
        ref: "collision_course", category: "negative", info: {name: "Collision Course",
        description: "Look up."},
        hidden: true,
        unique: true,
        uncurable: true,
        persistThroughDeath: true,
        regs: {},
        actionsOnMovement: [
            () => runAction_ifElse_condition(isCharInDimension(accessCurrentTurnChar(), MapDimension.end), 1, 0),
            // TRUE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.05, 1),
                // TRUE v
                    () => runAction_loadActionsToRunInstantly([
                        () => runAction_overlay("explosion_deep", '#000000', 0.3, 4000, 500, 250),
                        () => runAction_waitSeconds(1),
                        () => runAction_sound('whoosh_up', 2, 0.5, true),
                        () => runAction_sound('explosion', 1.2, 0.7),
                        () => runAction_overlay("explosion_deep", '#a3180e', 1, 0, 250, 1500),
                        () => runAction_overlay("explosion", '#db8709', 0.6, 0, 1500, randomWholeNumberRange(2000, 4000)),
                        () => runAction_cleanseEffect(accessCurrentTurnChar(), "collision_course"), // Clear secret effect once it procs
                        () => runAction_loopGen_charList(chList_notThisTurn(true, chList_withinDist(accessCurrentTurnChar().onTile, 600, true, accessFullCharList())), 1),
                        // LOOP v
                            () => runAction_damage(accessCurrentTurnChar(), accessCurrentLoopChar(), 200, "$name was hit by a ?DEEPRED[meteor].", undefined, false, false),
                        () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 200, "$name was hit by a ?DEEPRED[meteor]."), // Damage current player AFTER so that the excess actions are not cancelled                
                        () => runAction_message("You got hit by a meteor and took ?DMG[200 Damage]."),
                    ]),
        ]
    },

    compulsion: {
        ref: "compulsion", category: "negative", info: {name: "?COMPULS[Accursed Compulsion]",
        description: "Pull a ?DEEPRED[Curse Card] at the ?TURN[end of your Turn].\n" + 
        "?MOVEMULT[+]?CHANGE[{$nreg_movementIncrease}] ?MOVEMULT[Movement Multiplier] that ?CHANGE[increases by {0.15}] at the ?TURN[end of each Turn]."},
        imgOverride: "compulsion_shrine",
        colourOverride: "#343434",
        uncurable: true,
        unique: true,
        regs: {
            numRegs: {movementIncrease: 0.15}
        },
        actionsOnTurnEnd: [
            () => runAction_effectUpdateRegValue(accessEffectReg(), {numRegs: {movementIncrease: Math.round(((accessEffNumVals().movementIncrease ?? 0) * 100) + 15) / 100}}),
            () => runAction_sound("cshrine", 1, 0.7),
            () => runAction_sound("timeshift", 0.4, 0.7),
            () => runAction_overlay("compulsion", "#ff5050", 0.4, 10, 200, 300),
            () => runAction_card("curse"),
            () => runAction_waitSeconds(0.2), // Nice to have a delay when multiple cards are pulled in a row
        ]
    },

    dimension_effects_hell: {
        ref: "dimension_effects_hell", category: "negative", info: {name: "?HELL[Hell]",
        description: "?MOVE[+33% Turn Movement]. Reduce incoming ?DMG[Damage] by 99%.",
        quip: "?FIRE[You can't escape that easily.]"},
        colourOverride: "#8d2a13",
        imgOverride: "hell",
        unique: true,
        uncurable: true,
        regs: {},
        actionsOnBeforeTurnStartTransition: [
            () => runAction_overlay("hellcolour", "#e56c34", 0.3, 500, 0, 0, true),
        ]
        // No actions - handled in computeEffectiveValue_damage
    },

    dimension_effects_super_hell: {
        ref: "dimension_effects_super_hell", category: "negative", info: {name: "?SUPERHELL[Super Hell]",
        description: "All incoming ?DMG[Damage] is ?DMG[Non-Lethal]. Total ?MOVE[Turn Movement] has a minimum value of 1 and a maximum value of 6.",
        quip: "?WHITE[\"As long as you live, you will suffer.\"]"},
        colourOverride: "#000000",
        imgOverride: "super_hell",
        unique: true,
        uncurable: true,
        regs: {},
        actionsOnBeforeTurnStartTransition: [
            () => runAction_overlay("hellcolour", "#4f0000", 0.2, 500, 0, 0, true),
        ]
        // No actions - handled in runAction_damage and computeEffectiveValue_movement
    },

    directionally_challenged: {
        ref: "directionally_challenged", category: "negative", info: {name: "?MOVE[Directionally Challenged]",
        description: "If your total ?MOVE[Turn Movement] is divisible by $nreg_divisor, it will be multiplied by -1."},
        imgOverride: "question",
        colourOverride: "#145f87",
        regs: {
            numRegs: {divisor: 4}
        },
        // No actions - handled in computeEffectiveValue_movement
    },

    genetic_fragility: {
        ref: "genetic_fragility", category: "negative", info: {name: "?SUPERHELL[Genetic Fragility]",
        description: "Respawn with only $nreg_healthModifier% ?HEALTH[Max Health]."},
        imgOverride: "dna",
        colourOverride: "#b87777",
        unique: true, // Although unique, the card that gives this effect handles it seperately
        uncurable: true,
        persistThroughDeath: true,
        regs: {
            numRegs: {healthModifier: 0.5},
        },
        // No actions - handled in computeEffectiveValue_respawnHealth
    },

    keep_inventory_false: {
        ref: "t_max_health_decrease", category: "negative", info: {name: "/gamerule keepInventory false",
        description: "You will drop all of your ?RARE[Items] on ?DEEPRED[death]."},
        imgOverride: "bag",
        colourOverride: "#145f87",
        regs: {},
        actionsOnEffectEnd: [
            () => runAction_loadReg_numValueReg(accessEffectOwnerChar().items.length),
            () => runAction_loopGen_number(accessEffectOwnerChar().items.length, 2),
            // TRUE v
                () => runAction_loadReg_numValueReg(accessNumValueReg() - 1),
                () => runAction_itemDrop(accessEffectOwnerChar().items[accessNumValueReg()], true),
        ]
    },

    plague: {
        ref: "plague", category: "negative", info: {name: "?PLAGUE[The Plague]",
        description: "Take ?NRANGE[($nreg_lowerDamage -> $nreg_upperDamage)] ?DMG[Damage] at the end of your turn. Passing a character will infect them with this effect."},
        colourOverride: '#126912',
        imgOverride: "skull",
        unique: true,
        uncurable: true,
        regs: {
            strRegs: {damageMessage: "$name succumbed to ?DEEPRED[the Plague].", sfx: "plague"},
            numRegs: {lowerDamage: 1, upperDamage: 2},
        },
        actionsOnTurnStart: [ // Doesn't actually mention this behaviour but it makes sense
            () => runAction_ifElse_condition(chList_notThisTurn(true, chList_onTile(accessCurrentTurnChar().onTile, true, chList_alive())).length > 0, 3),
            // TRUE v
                () => runAction_loopGen_charList(chList_notThisTurn(true, chList_onTile(accessCurrentTurnChar().onTile, true, chList_alive())), 1),
                // LOOP v
                    () => runAction_effect_ACYCLIC(accessCurrentLoopChar(), "plague", {}, {}, -1),
                () => runAction_message("?PLAGUE[The Plague spreads...]"),
        ],
        actionsOnMovement: [
            () => runAction_ifElse_condition(chList_notThisTurn(true, chList_onTile(accessCurrentTurnChar().onTile, true, chList_alive())).length > 0, 3),
            // TRUE v
                () => runAction_loopGen_charList(chList_notThisTurn(true, chList_onTile(accessCurrentTurnChar().onTile, true, chList_alive())), 1),
                // LOOP v
                    () => runAction_effect_ACYCLIC(accessCurrentLoopChar(), "plague", {}, {}, -1),
                () => runAction_message("?PLAGUE[The Plague spreads...]"),
        ],
        actionsOnTurnEnd: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), accessEffNumVals().lowerDamage, accessEffNumVals().upperDamage, 1, null),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessRngRangeRegisterVal(), accessEffStrVals().damageMessage, {sfx: accessEffStrVals().sfx, vol: 0.5}),
            () => runAction_message("You took ?DMG[" + accessRngRangeRegisterVal() + " Damage] from " + accessEffectReg().type.info.name + "."),
        ],
    },

    sleepwalker: {
        ref: "sleepwalker", category: "negative", info: {name: "Sleepwalker",
        description: "?CHANCE[50% Chance] each ?TURN[Turn] to teleport ?NRANGE[(-$nreg_baseRange -> $nreg_baseRange)] tiles."},
        imgOverride: "zzz",
        uncurable: true,
        colourOverride: "#467f9e",
        regs: {
            numRegs: {baseRange: 2}
        },
        actionsOnBeforeTurnStartTransition: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.5, 2, 0),
            // TRUE v
                () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 0 - (accessEffNumVals().baseRange ?? 0), (accessEffNumVals().baseRange ?? 0)),
                () => runAction_teleport(accessCurrentTurnChar(), accessRngRangeRegisterVal()),
        ]
    },

    soulbond: { // GLOBAL ONLY
        ref: "soulbond", category: "negative", info: {name: "?GOLDEN[Soulbond]",
        description: "Inflicted ?DMG[Damage] is spread across all alive characters."},
        colourOverride: "#928b25",
        unique: true,
        uniqueStacking: true,
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - handled in runAction_damage
    },

    split_personality: {
        ref: "split_personality", category: "negative", info: {name: "Split Personalities",
        description: "Pull a new ?VOICE[Voice Rule] at the ?TURN[start of each Turn]."},
        imgOverride: "people",
        colourOverride: "#145f87",
        uncurable: true,
        unique: true,
        regs: {},
        actionsOnTurnStart: [
            () => runAction_card("voice"),
        ]
    },

    stupidity: {
        ref: "stupidity", category: "negative", info: {name: "Stupidity",
        description: "You don't think twice about anything. Event, Item and Tile Choices are made ?LUCK[randomly]."},
        imgOverride: "question_flipped",
        colourOverride: '#1d821d',
        unique: true,
        uniqueStacking: true,
        regs: {},
        // No actions - handled in runAction_choiceTile
    },

    stupidity_instant_other_choice_hidden: { 
        // Special effect for certain cases where item and text choice should be random and instant. 
        // Used by items with random targets
        ref: "stupidity_instant_other_choice_hidden", category: "negative", info: {name: "Random Choice",
        description: "Choices are made ?LUCK[randomly]."},
        imgOverride: "question_flipped",
        colourOverride: '#ffffff',
        unique: true,
        uniqueStacking: true,
        hidden: true,
        regs: {},
        // No actions - handled in runAction_choice and runAction_itemChoice
    },

    stupidity_instant_tile_choice_hidden: { 
        // Special effect for certain cases where tile choice should be random and instant. 
        // Used by items with random targets.
        // Bots also have this mechanic, but without the effect (incase its accidentally cured)
        ref: "stupidity_instant_tile_choice_hidden", category: "negative", info: {name: "Random Tile Choice",
        description: "Tile Choices are made ?LUCK[randomly]."},
        imgOverride: "question_flipped",
        colourOverride: '#ffffff',
        unique: true,
        uniqueStacking: true,
        hidden: true,
        regs: {},
        // No actions - handled in runAction_choiceTile
    },

    t_card_on_turn_start_negative: {
        ref: "t_card_on_turn_start_negative", category: "negative", info: {name: "Curse Card Draw",
        description: "Pull a Curse Card at the start of your next turn."},
        imgOverride: "single_card",
        hidden: true,
        uncurable: true,
        persistThroughDeath: true,
        regs: {
            strRegs: {cardType: "curse"}
        },
        actionsOnTurnStart: [
            () => runAction_card(accessEffStrVals().cardType),
            () => runAction_waitSeconds(0.2), // Nice to have a delay when multiple cards are pulled in a row
        ]
    },

    t_damage_on_movement: {
        ref: "t_damage_on_movement", category: "negative", info: {name: "Broken Leg",
        description: "?CHANCE[$nreg_chance% Chance] to take ?DMG[$nreg_damage Damage] on each ?MOVE[Movement].", quip: "Maybe you'll walk it off?"},
        imgOverride: "bone_broken",
        regs: {
            strRegs: {damageMessage: "$name ?DEEPRED[didn't walk it off]."},
            numRegs: {damage: 1, chance: 0.3},
        },
        actionsOnMovement: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), accessEffNumVals().chance, 1),
            // TRUE v
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessEffNumVals().damage, accessEffStrVals().damageMessage, {sfx: "bone_crack", vol: randomNumberRange(0.5, 0.8)}),
        ]
    },

    t_damage_fixed_on_turn_end: {
        ref: "t_damage_fixed_on_turn_end", category: "negative", info: {name: "Bleeding",
        description: "Take ?DMG[$nreg_damage Damage] at the end of your turn."},
        imgOverride: "drop",
        regs: {
            strRegs: {damageMessage: "$name ?DEEPRED[bled out].", sfx: "damage_taken"},
            numRegs: {damage: 1},
        },
        actionsOnTurnEnd: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessEffNumVals().damage, accessEffStrVals().damageMessage, {sfx: accessEffStrVals().sfx, vol: 0.5}),
            () => runAction_message("You took ?DMG[" + accessEffNumVals().damage + " Damage] from " + accessEffectReg().type.info.name + "."),
        ]
    },

    t_damage_varied_on_turn_end: {
        ref: "t_damage_varied_on_turn_end", category: "negative", info: {name: "Bleeding",
        description: "Take ?NRANGE[($nreg_lowerDamage -> $nreg_upperDamage)] ?DMG[Damage] at the end of your turn."},
        imgOverride: "drop",
        regs: {
            strRegs: {damageMessage: "$name ?DEEPRED[bled out].", sfx: "damage_taken"},
            numRegs: {lowerDamage: 1, upperDamage: 2},
        },
        actionsOnTurnEnd: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), accessEffNumVals().lowerDamage, accessEffNumVals().upperDamage, 1, null),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessRngRangeRegisterVal(), accessEffStrVals().damageMessage, {sfx: accessEffStrVals().sfx, vol: 0.5}),
            () => runAction_message("You took ?DMG[" + accessRngRangeRegisterVal() + " Damage] from " + accessEffectReg().type.info.name + "."),
        ]
    },

    t_damage_fixed_nl_on_turn_start: {
        ref: "t_damage_fixed_nl_on_turn_start", category: "negative", info: {name: "Bleeding",
        description: "Take ?DMG[$nreg_damage Non-Lethal Damage] at the start of your turn."},
        imgOverride: "drop",
        regs: {
            strRegs: {damageMessage: "$name ?DEEPRED[bled out].", sfx: "damage_taken"},
            numRegs: {damage: 1},
        },
        actionsOnTurnStart: [
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessEffNumVals().damage, accessEffStrVals().damageMessage, {sfx: accessEffStrVals().sfx, vol: 0.5}, true),
            () => runAction_message("You took ?DMG[" + accessEffNumVals().damage + " Non-Lethal Damage] from " + accessEffectReg().type.info.name + "."),
        ]
    },

    t_damage_increase_flat: {
        ref: "t_damage_increase_flat", category: "negative", info: {name: "Frail",
        description: "Increase all incoming ?DMG[Damage] by $nreg_damageIncrease."},
        imgOverride: "no_shield",
        regs: {
            numRegs: {damageIncrease: 1},
        },
        // No actions - handled in computeEffectiveValue_damage
    },

    t_damage_increase_modifier: {
        ref: "t_damage_increase_modifier", category: "negative", info: {name: "Proportional Damage Increase",
        description: "Increase all incoming ?DMG[Damage] by $nreg_percentDamageIncrease%."},
        imgOverride: "no_shield",
        regs: {
            numRegs: {percentDamageIncrease: 0.1},
        },
        // No actions - handled in computeEffectiveValue_damage
    },

    t_death_mark: {
        ref: "t_death_mark", category: "negative", info: {name: "Marked for Death",
        description: "When this effect expires, take ?DMG[999 Damage].", quip: "\"You all just be careful now.\""},
        colourOverride: "#644848",
        imgOverride: "skull",
        persistThroughDeath: true,
        regs: {
            strRegs: {damageMessage: "$name couldn't escape the ?DEEPRED[inevitable]."}
        },
        actionsOnLastTurnWithEffect: [
            () => runAction_overlay("deathmark", '#000000', 1, 0, 0, 5000),
            () => runAction_sound('death_bell', 1, 0.6),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 999, accessEffStrVals().damageMessage, undefined),
            () => runAction_message("You managed to cheat ?DEEPRED[death]. Just be careful now..."), // Only if they live
        ]
    },

    t_explode_on_effect_end: {
        ref: "t_explode_on_effect_end", category: "negative", info: {name: "Imminent Explosion",
        description: "When this effect expires, you will ?FIRE[explode] and deal ?DMG[$nreg_damage AoE Damage] to all characters within a ?DIST[$nreg_radius ETu] radius ?GRAY[(including you)]."},
        imgOverride: "bomb",
        regs: {
            strRegs: {selfMessage: "$name ?DEEPRED[blew up].", othersMessage: "$name was caught in $culprit's ?DEEPRED[explosion].", sfx: "explosion"},
            numRegs: {damage: 5, radius: 3},
        },
        actionsOnLastTurnWithEffect: [
            () => runAction_sound(accessEffStrVals().sfx, 0.5, randomNumberRange(1, 1.2)),
            () => runAction_loopGen_charList(chList_alive(true, chList_notThisTurn(true, chList_withinDist(accessCurrentTurnChar().onTile, tileUnitsToDist(accessEffNumVals().radius)))), 1),
            // LOOP v
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentLoopChar(), accessEffNumVals().damage, accessEffStrVals().othersMessage, undefined, false, false),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessEffNumVals().damage, accessEffStrVals().selfMessage, undefined),
            () => runAction_message("You ?FIRE[exploded] and took ?DMG[" + accessEffNumVals().damage + " Damage]."),
        ]
    },

    t_healing_decrease_modifier: {
        ref: "t_healing_decrease_modifier", category: "negative", info: {name: "Decreased Healing",
        description: "Decrease all ?HEAL[Healing] and ?OHEAL[Overhealing] by $nreg_percentDecrease%."},
        imgOverride: "down_arrow",
        regs: {
            numRegs: {percentDecrease: 0.3},
        },
        // No actions - handled in computeEffectiveValue_heal
    },

    t_immobile: {
        ref: "t_immobile", category: "negative", info: {name: "Immobile",
        description: "You can't ?MOVE[move].",
        quip: "Takes priority over all other ?MOVE[Movement]-based effects, including limits."},
        imgOverride: "frozen",
        regs: {},
        // No actions - handled in computeEffectiveValue_movement
    },

    t_max_health_decrease: {
        ref: "t_max_health_decrease", category: "negative", info: {name: "Decrease Max Health",
        description: "Decrease ?HEALTH[Max Health] by $nreg_decrease."},
        imgOverride: "broken_heart",
        regs: {
            numRegs: {decrease: 1},
        },
    },

    t_money_loss_on_effect_end: {
        ref: "t_money_on_effect_end", category: "negative", info: {name: "Upcoming Payment",
        description: "When this effect expires, lose ?MONEY[$$nreg_money]."},
        colourOverride: "#793427",
        imgOverride: "dollar",
        persistThroughDeath: true, // usually makes them unavoidable
        uncurable: true,
        regs: {
            numRegs: {money: 50}
        },
        actionsOnLastTurnWithEffect: [
            () => runAction_sound('money', 0.6, 0.7),
            () => runAction_money(accessCurrentTurnChar(), 0 - (accessEffNumVals().money ?? 50)),
            () => runAction_alert("-$$$", {cols: ['#6a500f', '#927f15', '#82651d'], dir: 10})
        ]
    },

    t_movement_cap: {
        ref: "t_movement_cap", category: "negative", info: {name: "Capped Movement",
        description: "Total ?MOVE[Turn Movement] is capped at $nreg_cap."},
        imgOverride: "capped_arrow",
        regs: {
            numRegs: {cap: 5},
        },
        // No actions - handled in computeEffectiveValue_movement
    },

    t_movement_reduction_flat: {
        ref: "t_movement_reduction_flat", category: "negative", info: {name: "Reduced Movement",
        description: "Reduce total ?MOVE[Turn Movement] by $nreg_decrease."},
        imgOverride: "left_arrow",
        regs: {
            numRegs: {decrease: 1},
        },
        // No actions - handled in computeEffectiveValue_movement
    },

    t_movement_reduction_modifier: {
        ref: "t_movement_reduction_modifier", category: "negative", info: {name: "Reduced Movement",
        description: "Reduce total ?MOVE[Turn Movement] by $nreg_percentDecrease%."},
        imgOverride: "down_arrow",
        regs: {
            numRegs: {percentDecrease: 0.2},
        },
        // No actions - handled in computeEffectiveValue_movement
    },

    t_silence: {
        ref: "t_silence", category: "negative", info: {name: "Silenced",
        description: "You can't use any ?RARE[Items]."},
        imgOverride: "silence",
        regs: {},
        // No actions - presence is used by the component.
    },

    t_slip_chance: {
        ref: "t_slip_chance", category: "negative", info: {name: "Slippery",
        description: "?CHANCE[$nreg_chance% Chance] to slip on each ?MOVE[Movement], losing all remaining ?MOVE[Turn Movement] and ending your Turn early."},
        imgOverride: "peel",
        regs: {
            numRegs: {chance: 0.05},
        },
        actionsOnMovement: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), accessEffNumVals().chance, 4),
            // TRUE v
                () => runAction_sound("slip", 1, 1, false),
                () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg(), false),
                () => runAction_message("You slipped over, ending your Turn early."),
                () => runAction_endTurn(),
        ]
    },

    t_turn_loss_hidden: {
        ref: "turn_loss_hidden", category: "negative", info: {name: "Turn Loss",
        description: "Lose your next turn."},
        hidden: true,
        unique: true,
        uniqueStacking: true, // Multiple turn loss events can stack with this on
        regs: {
            strRegs: {message: "You're just not feeling it today. You've lost this turn."},
        },
        actionsOnTurnStart: [
            () => runAction_message(accessEffStrVals().message),
            () => runAction_endTurn(),
        ]
    },

    t_turn_shop_less_items: {
        ref: "t_turn_shop_less_items", category: "negative", info: {name: "Out of stock",
        description: "-$nreg_decrease ?RARE[Items] in your ?SHOP[Turn Shop] (min. 1)."},
        imgOverride: "shop",
        regs: {
            numRegs: {decrease: 1},
        },
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    wobbly: {
        ref: "wobbly", category: "negative", info: {name: "Wobbly",
        description: "?CHANCE[$nreg_chance% Chance] for each movement to be reversed."},
        imgOverride: "question",
        regs: {
            numRegs: {chance: 0.2}
        },
        // No actions - handled in computeEffectiveValue_movementIndividual
    },

    // - OTHER -

    b_john_wick: {
        ref: "b_john_wick", category: "other", info: {name: "?HELL[Baba Yaga]",
        description: "Target: $sreg_targetDisplay. Hired by $sreg_hirerDisplay.\nAlways move towards the target. If John Wick doesn't have a ?HELL[Wick's Pistol], give him one at ?TURN[the start of his Turn]."},
        colourOverride: "#acacac",
        imgOverride: "johnwick",
        uncurable: true,
        persistThroughDeath: true,
        regs: {strRegs: {hirer: "", hirerDisplay: "None", target: "", targetDisplay: "None"}},
        actionsOnTurnStart: [
            () => runAction_ifElse_condition(!accessCurrentTurnChar().items.some(i => i.type.ref === "slider_phone_wick_pistol"), 2, 0),
            // TRUE v
                () => runAction_loadReg_newItem_ACYCLIC("slider_phone_wick_pistol", {strRegs: {hirer: accessEffStrVals().hirer, target: accessEffStrVals().target}}),
                () => runAction_editCharItems(accessCurrentTurnChar(), accessItemReg(), false, true, true),
        ],
        actionsOnItemUse: [ // After each Item use, check if it lead to the target dying
            () => runAction_ifElse_condition(!isCharAlive(getCharFromRef(accessEffStrVals().target)), 10, 0),
            // TRUE v
                () => runAction_music("john_wick_theme", 15),
                () => runAction_waitSeconds(3),
                () => runAction_sound("phone_ring", 0.4, 0.9),
                () => runAction_dialogueLine("The phone rings...", "narration"),
                () => runAction_sound("ding", 0.5, 1.8),
                () => runAction_dialogueLine("It is done.", accessCurrentTurnChar().display),
                () => runAction_sound("ding", 0.4, 2.5),
                () => runAction_dialogueClose(),
                () => runAction_music("john_wick_theme", 15, true),
                // Label bot as able to die
                () => runAction_effect_ACYCLIC(accessCurrentTurnChar(), "bot_perishable", {}, {
                    strRegs: {damageMessage: "$name ?GOLDEN[finished the job]."}
                }, 1, false),
        ]
        // Presence is used in computeEffectiveValue_movement
    },

    b_something: {
        ref: "b_something", category: "other", info: {name: "?LATIN[anima venans]",
        description: "Target: $sreg_targetDisplay. ?MOVE[+20% Movement] per ?DEEPRED[direct kill] by the Target. Moves towards the Target if within the same dimension, shifting direction if necessary.\n" + 
        "Deal ?DMG[100 Damage] to any character on Tiles that you pass whilst ?MOVE[moving]. If the Target is encountered, both characters take ?DMG[1000000 AoE Damage]."},
        colourOverride: "#ffffff",
        imgOverride: "super_hell",
        uncurable: true,
        persistThroughDeath: true,
        regs: {strRegs: {target: "", targetDisplay: "None"}},
        actionsOnMovement: [ 
            // After each movement, if the bot is at a split path, they can turn around if necessary
            () => runAction_ifElse_condition(
                (
                    // Long ass condition to check whether to turn around
                    getTileDimension(accessCurrentTurnChar().onTile) === getTileDimension(getCharFromRef(accessEffStrVals().target).onTile) && // Dimension check
                    [...accessCurrentTurnChar().onTile.prevTiles, ...accessCurrentTurnChar().onTile.nextTiles].length > 2 && // Split path check
                    ((getTileGlobalXPos(accessCurrentTurnChar().onTile) - getTileGlobalXPos(getCharFromRef(accessEffStrVals().target).onTile) > 0 && accessMovementsRemainingReg() > 0) || 
                    (getTileGlobalXPos(accessCurrentTurnChar().onTile) - getTileGlobalXPos(getCharFromRef(accessEffStrVals().target).onTile) < 0 && accessMovementsRemainingReg() < 0))
                ), 
            1, 0),
            // TRUE v
                () => runAction_loadReg_movementsRemainingUpdate(accessMovementsRemainingReg() * -2),

            // Damage part vvv
            () => runAction_ifElse_condition(chListTemplate_aliveOnCharsTile(accessCurrentTurnChar()).length > 0, 6), // Check if there are others on the Tile
            // TRUE v
                () => runAction_sound("benthic", 0.7, randomNumberRange(0.3, 0.4)),
                () => runAction_loopGen_charList(chListTemplate_aliveOnCharsTile(accessCurrentTurnChar()).filter(c => c.display.refName !== "something"), 4),
                // LOOP v
                    () => runAction_ifElse_condition(accessCurrentLoopChar().display.refName === accessEffStrVals().target, 2, 1),
                    // TRUE v
                        () => runAction_damage(accessCurrentTurnChar(), accessCurrentLoopChar(), 1000000, "$name's ?SUPERHELL[was finally found].", {sfx: "damage_taken", vol: 0.6}, false, false),
                        () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 1000000, "$name's ?LATIN[dispersed]."),
                    // FALSE v
                        () => runAction_damage(accessCurrentTurnChar(), accessCurrentLoopChar(), 100, "$name's ?SUPERHELL[soul was harnessed].", {sfx: "damage_taken", vol: 0.6}, false, false),
        ]
        // Presence is used in computeEffectiveValue_movement twice
    },

    b_warden: {
        ref: "b_warden", category: "other", info: {name: "Warden Lurking",
        description: "If Blinded, ?CHANCE[4% Chance] to take ?DMG[50 Damage] on each movement."},
        imgOverride: "exclamation_mark",
        hidden: true,
        uncurable: true,
        regs: {},
        actionsOnMovement: [
            () => runAction_ifElse_condition(charHasEffect_ACYCLIC(accessCurrentTurnChar(), "blindness"), 4),
            // TRUE v
                () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.04, 3),
                // TRUE v
                    () => runAction_sound("warden_charge", 0.5, 1, true),
                    () => runAction_sound("warden_shot", 0.5, 0.8),
                    () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 50, "$name was ?DEEPRED[obliterated] by The Warden."),
        ]
    },

    hallowed_shrine: {
        ref: "hallowed_shrine", category: "other", info: {name: "?HSHRINE[Hand of Death]",
        description: "You have invoked the ?HSHRINE[Hallowed Shrine] once this ?TURN[Turn]."},
        colourOverride: "#8ede92",
        imgOverride: "handlife",
        uncurable: true,
        unique: true,
        persistThroughDeath: true,
        regs: {},
        // Does nothing - presence is used by the item
    },

    havoc_colourblind: { // GLOBAL ONLY
        ref: "havoc_colourblind", category: "other", info: {name: "?WHITE[Colourblind]",
        description: "All Tiles are ?BATHBOMB[Hidden]."},
        imgOverride: "eye",
        colourOverride: "#a19ea1",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        actionsOnEffectGain: [
            () => runAction_tileReactivityUpdate()
        ],
        actionsOnEffectEnd: [
            () => runAction_tileReactivityUpdate()
        ]
        // Primary functionality through presence used by Tile component
    },

    havoc_eclipse: { // GLOBAL ONLY
        ref: "havoc_eclipse", category: "other", info: {name: "?LUNAR[Eclipse 8]",
        description: "Taking ?DMG[Damage] whilst below ?HEALTH[100% Max Health] applies a stack of ?GRAY[Curse], giving ?HEALTH[-1 Max Health] until your next ?DEEPRED[death]."},
        imgOverride: "moon",
        colourOverride: "#36697e",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by runAction_damage
    },

    havoc_electrostasis: {
        ref: "havoc_electrostasis", category: "negative", info: {name: "?GLASS[Electrostasis]",
        description: "?CHANCE[1% Chance] to take ?DMG[20 Damage] on each ?MOVE[Movement].", quip: "Surely it doesn't strike the same place twice."},
        imgOverride: "lightning",
        colourOverride: "#e4da4e",
        regs: {},
        actionsOnMovement: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.01, 3),
            // TRUE v
                () => runAction_sound('lightning', randomNumberRange(0.8, 1), randomNumberRange(0.7, 1.3)),
                () => runAction_overlay("lightning", "#d8f5ff", 1, 1, 100, 2000),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 20, "$name was ?DEEPRED[struck by lightning].", undefined),
        ]
    },

    havoc_equilibrium: { // GLOBAL ONLY
        ref: "havoc_equilibrium", category: "other", info: {name: "?YOGG[Equilibrium]",
        description: "?SHOP[Shops] contain ?YOGG[TRUE random] Item selections."},
        imgOverride: "equilibrium",
        colourOverride: "#ffffff",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by the shop reroll function.
    },

    havoc_hidden_fees: { // GLOBAL ONLY
        ref: "havoc_hidden_fees", category: "other", info: {name: "?MONEY[Hidden Fees]",
        description: "All expeditures charge ?NRANGE[(10 -> 20)]% extra ?MONEY[money], bringing you into debt if necessary."},
        imgOverride: "money",
        colourOverride: "#eab27a",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - handled in computeEffectiveValue_money
    },

    havoc_glitch: { // GLOBAL ONLY
        ref: "havoc_glitch", category: "other", info: {name: "?CORRUPT[G????????litch]",
        description: "All generated ?RARE[Items] will be ?CORRUPT[Corrupted], randomising their number values if possible."},
        imgOverride: "glitch",
        colourOverride: "#d900ff",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by item gen functions.
    },

    havoc_incomprehension: { // GLOBAL ONLY
        ref: "havoc_incomprehension", category: "other", info: {name: "Incomprehension",
        description: "Disables the description box... oh wait."},
        imgOverride: "question_flipped",
        colourOverride: "#cca6ee",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by the component.
    },

    havoc_let_it_ride: { // GLOBAL ONLY
        ref: "havoc_let_it_ride", category: "other", info: {name: "?GOLDEN[Let It Ride]",
        description: "Calculated number ranges ?NRANGE[(x -> y)] will always update to either 7 if rolled positive or -7 if rolled negative, no matter the range's limits."},
        imgOverride: "roulette",
        colourOverride: "#eec57c",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - handled in computeEffectiveValue_numRangeOutput
    },

    havoc_misfortune: { // GLOBAL ONLY
        ref: "havoc_misfortune", category: "other", info: {name: "?BLUE[Misfortune]",
        description: "Using an ?RARE[Item] has a ?CHANCE[50% Chance] to apply a ?DEEPRED[random debuff] for ?TURN[2 Turns]."},
        imgOverride: "misfortune",
        colourOverride: "#211c2e",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        actionsOnItemUse: [
            () => runAction_ifElse_chance(accessCurrentTurnChar(), 0.5, 3, 0),
            // TRUE v
                () => runAction_sound("cshrine", 0.6, randomNumberRange(1.4, 1.7)),
                () => runAction_overlay("misfortune", "#c0dc4d", 0.4, 10, 300, 300),
                () => runAction_effectFromWeightedPoolItem_ACYCLIC(accessCurrentTurnChar(), randomSingleElementFromWeightedList(effectPool_negative), 2, false),
        ]
    },

    havoc_murphys_law: { // GLOBAL ONLY
        ref: "havoc_murphys_law", category: "other", info: {name: "?CHANCE[Murphy's Law]",
        description: "?CHANCE[% Chance]-based events are guaranteed to hit.",
        quip: "Does not effect Minigames."},
        imgOverride: "percent",
        colourOverride: "#52f5c4",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - handled in computeEffectiveValue_chance
    },

    havoc_obesity_endemic: { // GLOBAL ONLY
        ref: "havoc_obesity_endemic", category: "other", info: {name: "?DEW[Obesity Endemic]",
        description: "All characters are too wide to be overtaken. Movement onto an occupied Tile is blocked."},
        imgOverride: "big_boned",
        colourOverride: "#245d45",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by runAction_move
    },

    havoc_off_the_scales: { // GLOBAL ONLY
        ref: "havoc_off_the_scales", category: "other", info: {name: "?CHAOS[Off the Scales]",
        description: "Calculated number ranges ?NRANGE[(x -> y)] will have their picked value increased by ?CHAOS[(5 * your Variance Factor)%] before being used."},
        imgOverride: "shock",
        colourOverride: "#7a1299",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - handled in computeEffectiveValue_numRangeOutput
    },

    havoc_silence: { // GLOBAL ONLY
        ref: "havoc_silence", category: "other", info: {name: "?WHITE[Silence]",
        description: "?RARE[Items] can't be used."},
        imgOverride: "silence",
        colourOverride: "#ffffff",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by the component.
    },

    havoc_thai: { // GLOBAL ONLY
        ref: "havoc_thai", category: "other", info: {name: "?REDBLUE[ช่วงเวลาแห่งความเป็นไทยอย่างแท้จริงในชีวิตของคุณ]",
        description: "If you can read this then clearly the effect isn't active."},
        imgOverride: "thai",
        colourOverride: "#6b2424",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - just an indicator. Translating is done through the browser.
    },

    havoc_toak: { // Same as t_extra_cards, just with the havoc tag
        ref: "havoc_toak", category: "other", info: {name: "?BLUE[Three of a Kind]",
        description: "?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Card pull events give $nreg_extraCards extra random Cards."},
        imgOverride: "single_card",
        colourOverride: "#12998e",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {
            numRegs: {extraCards: 2},
        },
        // No actions - handled in runAction_card
    },

    havoc_whole_house_mad: { // GLOBAL ONLY
        ref: "havoc_whole_house_mad", category: "other", info: {name: "?FIRE[Whole House Mad]",
        description: "Turns are guaranteed to start with a random ?WHITE[! Event].",
        quip: "Only works in the ?OHEAL[Overworld] + some other conditions need to be fulfilled."},
        imgOverride: "exclamation_mark",
        colourOverride: "#ffffff",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - presence is used by gameloop
    },

    hot_potato: { // GLOBAL ONLY
        ref: "hot_potato", category: "other", info: {name: "?FIRE[Hot Potato]",
        description: "Completely randomised ?TURN[Turn Order].",
        quip: "Does not effect Minigames."},
        imgOverride: "question_flipped",
        colourOverride: "#f5a952",
        unique: true,
        uniqueStacking: true,
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {},
        // No actions - handled in gameloop
    },

    shop_override_corrupt: {
        ref: "shop_override_corrupt", category: "other", info: {name: "?CORRUPT[Shop Override]",
        description: "Your shop contains only ?CORRUPT[Corrupted Items]."},
        colourOverride: "#a9c0ed",
        imgOverride: "glitch",
        uncurable: true,
        unique: true,
        regs: {},
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    shop_override_newt: {
        ref: "shop_override_newt", category: "other", info: {name: "?LUNAR[Shop Override]",
        description: "Your shop contains only ?LUNAR[Lunar Items]."},
        colourOverride: "#163574",
        imgOverride: "moon",
        uncurable: true,
        unique: true,
        regs: {},
        // No actions - handled in computeEffectiveValue_shopTurnStartConfig
    },

    /*sonorous_whispers: { // GLOBAL ONLY but has a 'target' character that its linked to
        ref: "sonorous_whispers", category: "other", info: {name: "?YOGG[Sonorous Whispers]",
        description: "Target: $sreg_displayName.\nWhenever another character dies, $sreg_displayName will receive a random Item."},
        imgOverride: "lines",
        colourOverride: "#c3af56",
        uncurable: true, // Global assumes this anyway
        persistThroughDeath: true, // Global assumes this anyway
        regs: {
            numRegs: {targetId: 1},
            strRegs: {displayName: "Not set."}
        },
        // No actions - handled in computeEffectiveValue_chance
    },*/
    
    t_extra_cards: {
        ref: "t_extra_cards", category: "other", info: {name: "Extra Cards",
        description: "?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Card pull events give $nreg_extraCards extra random Cards."},
        imgOverride: "single_card",
        uncurable: true,
        regs: {
            numRegs: {extraCards: 1},
        },
        // No actions - handled in runAction_card
    },

    t_extra_cards_for_single_pull: {
        ref: "t_extra_cards_for_single_pull", category: "other", info: {name: "Extra Card",
        description: "The next ?BLESS[Blessing], ?FIRE[Cataclysm], or ?DEEPRED[Curse] Card pull event will give $nreg_extraCards extra random Cards."},
        imgOverride: "single_card",
        uncurable: true,
        regs: {
            numRegs: {extraCards: 1},
        },
        actionsOnCardPull: [
            () => runAction_cleanseEffect(accessCurrentTurnChar(), "t_extra_cards_for_single_pull"),
        ],
        // No other actions - handled in runAction_card
    },

    t_luck_modifier: {
        ref: "t_luck_modifier", category: "other", info: {name: "Luck Modifier",
        description: "Multiply odds of hitting ?CHANCE[% Chance]-based events by ?LUCK[x$nreg_mult]."},
        imgOverride: "clover",
        uncurable: true,
        regs: {
            numRegs: {mult: 1.5},
        },
        // No actions - handled in computeEffectiveValue_chance
    },

    t_pull_card_at_start_of_turn: {
        ref: "t_pull_card_at_start_of_turn", category: "other", info: {name: "Expected Card Pull",
        description: "Pull a $sreg_cardType at the start of your Turn."},
        imgOverride: "single_card",
        colourOverride: "#FFFFFF",
        hidden: true,
        uncurable: true,
        regs: {
            strRegs: {cardType: "curse"},
        },
        actionsOnTurnStart: [
            () => runAction_card(accessEffStrVals().cardType)
        ]
    },

    t_overlay_colour: {
        ref: "t_overlay_colour", category: "other", info: {name: "Overlay",
        description: "Spawns a static overlay each turn.", quip: "But quite frankly you shouldn't be reading this anyway?"},
        imgOverride: "square",
        uncurable: true,
        hidden: true,
        persistThroughDeath: true,
        regs: {
            numRegs: {opacity: 0.5},
            strRegs: {colour: '#ffffff'}
        },
        actionsOnBeforeTurnStartTransition: [
            () => runAction_overlay("t_overlay_colour" + accessEffStrVals().colour, accessEffStrVals().colour, accessEffNumVals().opacity, 0, 0, 0, true),
        ],
    },

    t_retrigger_cards: {
        ref: "t_retrigger_cards", category: "other", info: {name: "Retrigger Cards",
        description: "?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Cards will have their effects retriggered $nreg_extraTimes extra times."},
        imgOverride: "single_card",
        uncurable: true,
        regs: {
            numRegs: {extraTimes: 1},
        },
        // No actions - handled in runAction_card
    },

    t_retrigger_cards_for_single_pull: {
        ref: "t_retrigger_cards_for_single_pull", category: "other", info: {name: "Retrigger Cards",
        description: "?BLESS[Blessing], ?FIRE[Cataclysm], and ?DEEPRED[Curse] Cards will have their effects retriggered $nreg_extraTimes extra times."},
        imgOverride: "single_card",
        uncurable: true,
        regs: {
            numRegs: {extraTimes: 1},
        },
        actionsOnCardPull: [
            () => runAction_cleanseEffect(accessCurrentTurnChar(), "t_retrigger_cards_for_single_pull"),
        ],
        // No other actions - handled in runAction_card
    },

    tile_block_portal: {
        ref: "tile_block_portal", category: "other", info: {name: "Block Portal",
        description: "You used a Portal. This is just stopping you from going back through it."},
        colourOverride: "#5c90de",
        uncurable: true,
        unique: true,
        hidden: true,
        persistThroughDeath: true,
        regs: {},
        // No actions - just used by 2-way teleport tiles to prevent infinite loops
    },

    tile_reroll_dance: {
        ref: "tile_reroll_dance", category: "other", info: {name: "?DANCE[Dance Floor Reroll]",
        description: "Reroll the ?DANCE[Dance Floors] at the end of this turn."},
        colourOverride: "#edcff3",
        uncurable: true,
        unique: true,
        hidden: true,
        persistThroughDeath: true,
        regs: {},
        actionsOnLastTurnWithEffect: [
            () => runAction_loopGen_tileList(tlList_dance(true, tlList_inDimension(MapDimension.overworld)), 1),
            // LOOP v
                () => runAction_tileTypeUpdate(accessCurrentLoopTile(), randomSingleElementFromWeightedList(tilePool_danceFloor)),
            () => runAction_tileReactivityUpdate(),
        ]
    },

} satisfies Record<string, StatusEffectType>

export type StatusEffectRef = keyof typeof STATUS_EFFECT_TYPES