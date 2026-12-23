import { accessCharListReg, accessCurrentLoopChar, accessCurrentTurnChar, accessFullCharList, accessMovementsRemainingReg, accessRngRangeRegisterVal, accessTrapNumVals, accessTrapReg } from "../helpers/action-utils/action-register-access"
import { chList_alive, chList_notThisTurn, chList_onTile } from "../helpers/action-utils/list-filters"
import { runAction_alert, runAction_overlay, runAction_damage, runAction_editCharItems, runAction_effect, runAction_endTurn, runAction_heal, runAction_ifElse_condition, runAction_ifElse_currentTurnCharIs, runAction_ifElse_hasMoved, runAction_loadReg_charList, runAction_loadReg_movementsRemainingUpdate, runAction_loadReg_rollRangeRng, runAction_loopGen_charList, runAction_message, runAction_money, runAction_sound, runAction_teleport, runAction_dimension, runAction_trapDurabilityDecrement, runAction_trapDurabilityRefund, runAction_itemDrop } from "../helpers/actions"
import { charCanGetItems } from "../helpers/char-utils"
import { randomNumberRange, randomWholeNumberRange, randomSingleElementFromBalancedList } from "../helpers/rng"
import { MapDimension, type TrapType } from "../types/types"

// Definition of all Tile Types available
// h_(trap) means hidden, being used for events rather than being actual traps
export const TRAP_TYPES = {

    banana_peel: {
        ref: "banana_peel",
        displayName: "Banana Peel",
        startingDurability: 1,
        regs: {},
        actionsOnPassing: [
            () => runAction_sound("slip", 0.5, 1, true),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 1, "$name slipped on a ?DEEPRED[Banana Peel]."),
            () => runAction_message("You slipped on a Banana Peel left by $charname, ending your Turn early.\n\nYou also took ?DMG[1 Damage].", accessTrapReg().sourcePlayer),
            () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg(), false),
            () => runAction_endTurn(), // This implementation is not tested thoroughly and might have issues :p
        ],
    },

    banana_peel_natural: {
        ref: "banana_peel_natural",
        displayName: "Banana Peel",
        startingDurability: 1,
        regs: {},
        actionsOnPassing: [
            () => runAction_sound("slip", 0.5, 1, true),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), 1, "$name slipped on a ?DEEPRED[Banana Peel]."),
            () => runAction_message("You slipped on a random Banana Peel, ending your Turn early.\n\nYou also took ?DMG[1 Damage]."),
            () => runAction_loadReg_movementsRemainingUpdate(0 - accessMovementsRemainingReg(), false),
            () => runAction_endTurn(),
        ],
    },

    butterfly_effect: {
        ref: "butterfly_effect",
        displayName: "Butterfly Effect",
        startingDurability: 7,
        regs: {
            numRegs: {damage: 7}
        },
        actionsOnPassing: [
            () => runAction_sound("whoosh", 0.7, 0.6, true),
            () => runAction_ifElse_condition(chList_alive(true, chList_notThisTurn()).length === 0, 3, 4), // Check if current player is only alive character
            // TRUE v
                () => runAction_message("The winds of Fate travelled on and on, but never could find rest. In time, they could only circle ?DMG[back to you]."),
                () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessTrapNumVals().damage * 111, "$name had ?DEEPRED[no-one to save them from Fate]."),
                () => runAction_message("You took ?DMG[" + accessTrapNumVals().damage * 111 + " Damage]."),
            // FALSE v
                () => runAction_sound("damage_taken", 0.4, 0.6),
                () => runAction_loadReg_charList([randomSingleElementFromBalancedList(chList_alive(true, chList_notThisTurn()))]),
                () => runAction_damage(accessCurrentTurnChar(), randomSingleElementFromBalancedList(chList_alive(true, chList_notThisTurn())), accessTrapNumVals().damage, "$name was ?DEEPRED[collateral damage] after $culprit stepped on a butterfly."),
                () => runAction_message("You dealt ?DMG[" + accessTrapNumVals().damage + " Damage] to " + accessCharListReg()[0].display.displayName + " through a series of unknown, potentially related events.", accessCharListReg()[0]),
        ],
    },

    h_dropped_item: {
        ref: "h_dropped_item",
        displayName: "Dropped Item",
        notDangerous: true,
        startingDurability: 1,
        regs: {},
        actionsOnPassing: [
            () => runAction_message("There is a " + (accessTrapReg().itemRef?.type.info.name ?? "mystery item") + " on the floor. It looks like someone dropped it.\n\nYou pick it up and put it in your inventory.", undefined, accessTrapReg().itemRef),
            () => runAction_ifElse_condition(charCanGetItems(accessCurrentTurnChar()), 1, 3,),
            // TRUE v
                () => runAction_editCharItems(accessCurrentTurnChar(), accessTrapReg().itemRef, false, true),
            // FALSE v
                // This is a little silly because itemDrop doesn't work without an Item Owner
                // So what it does it is picks up the Item with ignoreLimit=true just to instantly drop it again
                () => runAction_editCharItems(accessCurrentTurnChar(), accessTrapReg().itemRef, false, true, true),
                () => runAction_itemDrop(accessCurrentTurnChar().items[accessCurrentTurnChar().items.length - 1], true),
                () => runAction_message("However... upon trying to pick it up, you realised that you're ?ORANGE[already carrying too many things].\n\nYou dropped this Item.")
        ],
    },

    hellevator: {
        ref: "hellevator",
        displayName: "Hellevator",
        startingDurability: 1,
        regs: {},
        actionsOnLand: [
            () => runAction_message("There's a three block wide hole here..."),
            () => runAction_dimension(accessCurrentTurnChar(), MapDimension.hell),
        ],
    },

    hypno_shroom: {
        ref: "hypno_shroom",
        displayName: "?UNIQUE[Hypno-shroom]",
        startingDurability: 1,
        regs: {
            numRegs: {mult: 2}
        },
        actionsOnPassing: [
            () => runAction_sound("hypno", 0.7, 1.3),
            () => runAction_loadReg_movementsRemainingUpdate(Math.round(accessMovementsRemainingReg() * -1 * (accessTrapNumVals().mult + 1))),
            () => runAction_alert("Hypno-shroom'd!", {cols: ["#7de9ff", "#f87dff"], dir: 40}),
        ],
    },

    jump_pad: {
        ref: "jump_pad",
        displayName: "High-Octane Jump Pad",
        notDangerous: true,
        startingDurability: 3,
        regs: {
            numRegs: {tiles: 8}
        },
        actionsOnPassing: [
            () => runAction_sound("boing", 0.6, 0.9),
            () => runAction_message("You hit $charname's Jump Pad.", accessTrapReg().sourcePlayer),
            () => runAction_sound('jump_pad', 1, randomNumberRange(0.8, 1.2)),
            () => runAction_ifElse_condition(accessMovementsRemainingReg() < 0, 1, 1),
            // TRUE v
                () => runAction_teleport(accessCurrentTurnChar(), 0 - accessTrapNumVals().tiles, false, "jump"),
            // FALSE v
                () => runAction_teleport(accessCurrentTurnChar(), accessTrapNumVals().tiles, false, "jump"),
        ],
    },

    /*landmine_pressure_natural: {
        ref: "landmine_pressure_natural",
        displayName: "Pressure-Release Landmine",
        startingDurability: 1,
        actionsOnLand: [
            //() => runAction_effect(accessCurrentTurnChar(), ) tbc effect that detonates the trap on movement, hitting closeby chars (if they teleport its fine)
            // also maybe a message?
        ]
    },*/

    landmine_natural: {
        ref: "landmine_natural",
        displayName: "Landmine",
        startingDurability: 1,
        regs: {
            numRegs: {damage: 50}
        },
        actionsOnPassing: [
            () => runAction_sound('landmine'),
            () => runAction_overlay("explosion", '#db8709', 0.9, 0, 500, randomWholeNumberRange(1500, 3000)),
            () => runAction_damage(accessCurrentTurnChar(), accessCurrentTurnChar(), accessTrapNumVals().damage, "$name stepped on a landmine."),
            () => runAction_message("You stepped on a landmine and took ?DMG[" + accessTrapNumVals().damage + " Damage]."), // Message after damage only shows if the player lives
        ],
    },

    landmine: {
        ref: "landmine",
        displayName: "Landmine",
        startingDurability: 1,
        regs: {
            numRegs: {damage: 50}
        },
        actionsOnPassing: [
            () => runAction_sound('landmine'),
            () => runAction_overlay("explosion", '#db8709', 0.9, 0, 500, randomWholeNumberRange(1500, 3000)),
            () => runAction_damage(accessTrapReg().sourcePlayer ?? accessCurrentTurnChar(), accessCurrentTurnChar(), accessTrapNumVals().damage, "$name stepped on $culprit's landmine."),
            () => runAction_message("You stepped on $charname's landmine and took ?DMG[" + accessTrapNumVals().damage + " Damage].", accessTrapReg().sourcePlayer), // Message after damage only shows if the player lives
        ],
    },

    legos: {
        ref: "legos",
        displayName: "Scattered Legos",
        startingDurability: 3,
        regs: {}, // None, having different upper and lower bounds feels useless when variance is in effect anyway
        actionsOnPassing: [
            () => runAction_loadReg_rollRangeRng(accessCurrentTurnChar(), 0, 2, 0, null),
            () => runAction_ifElse_condition(accessRngRangeRegisterVal() > 0, 3, 0),
            // TRUE v
                () => runAction_sound('legos', 1, randomNumberRange(0.9, 1.1)),
                () => runAction_damage(accessTrapReg().sourcePlayer ?? accessCurrentTurnChar(), accessCurrentTurnChar(), accessRngRangeRegisterVal(), "$name stepped on $culprit's legos."),
                () => runAction_message("You stepped on $charname's legos and took ?DMG[" + accessRngRangeRegisterVal() + " Damage].", accessTrapReg().sourcePlayer),
        ],
    },

    monopoly_hotel: {
        ref: "monopoly_hotel",
        displayName: "Monopoly Hotel",
        startingDurability: -1,
        regs: {
            numRegs: {money: 20}
        },
        actionsOnLand: [
            () => runAction_ifElse_currentTurnCharIs(accessTrapReg().sourcePlayer, 3, 9),
            // TRUE v
                () => runAction_sound('heal', 0.3, 0.7),
                () => runAction_heal(accessCurrentTurnChar(), 5),
                () => runAction_message("You've landed at your own hotel. The management team greets you with a smile.\n\nYou healed ?HEAL[5 HP]."),
            // FALSE v
                () => runAction_message("You've landed at $charname's hotel. The management team expects a payment of ?MONEY[$" + accessTrapNumVals().money + "].", accessTrapReg().sourcePlayer),
                () => runAction_ifElse_condition(accessCurrentTurnChar().money >= accessTrapNumVals().money, 4, 3),
                // TRUE v
                    () => runAction_sound('money', 0.8, randomNumberRange(1.2, 1.6)),
                    () => runAction_money(accessCurrentTurnChar(), 0 - accessTrapNumVals().money),
                    () => runAction_money(accessTrapReg().sourcePlayer, accessTrapNumVals().money),
                    () => runAction_message("You stayed at $charname's hotel and paid them ?MONEY[$" + accessTrapNumVals().money + "].", accessTrapReg().sourcePlayer),
                // FALSE v
                    () => runAction_sound('gun', 1, randomNumberRange(0.8, 1.1)),
                    () => runAction_damage(accessTrapReg().sourcePlayer ?? accessCurrentTurnChar(), accessCurrentTurnChar(), 30, "$name couldn't afford $culprit's hotel and was ?DEEPRED[assassinated] by the management team."),
                    () => runAction_message("You couldn't afford $charname's hotel and took ?DMG[30 Damage].", accessTrapReg().sourcePlayer),
        ],
    },

    spike_trap: {
        ref: "spike_trap",
        displayName: "Spike Trap",
        startingDurability: 4,
        regs: {
            numRegs: {damage: 4}
        },
        actionsOnPassing: [
            () => runAction_sound('spike_trap', 0.5, randomNumberRange(0.8, 1.2)),
            () => runAction_loopGen_charList(chList_onTile(accessTrapReg().onTile, true, accessFullCharList()), 1),
            // LOOP v
                () => runAction_damage(accessTrapReg().sourcePlayer ?? accessCurrentTurnChar(), accessCurrentLoopChar(), accessTrapNumVals().damage, "$name got impaled by $culprit's spike trap."),
            () => runAction_message("You walked past $charname's spike trap and took ?DMG[" + accessTrapNumVals().damage + " Damage].", accessTrapReg().sourcePlayer),
        ],
    },

    sleeping_bag: {
        ref: "sleeping_bag",
        displayName: "Sleeping Bag",
        startingDurability: 1,
        regs: {},
        actionsOnLand: [
            () => runAction_message("Looks like someone left a ?TRAP[Sleeping Bag] here... it looks oh so comfy..."),
            () => runAction_ifElse_hasMoved(2, 2),
            // TRUE v
                () => runAction_message("You've lost your next turn."),
                () => runAction_effect(accessCurrentTurnChar(), "t_turn_loss_hidden", {}, {strRegs: {message: "You slept through this turn."}}, 2, false),
            // FALSE v
                () => runAction_message("You've lost this turn."),
                () => runAction_endTurn(),
        ],
    },

} satisfies Record<string, TrapType>

export type TrapTypeRef = keyof typeof TRAP_TYPES