import { get } from "svelte/store"
import { botCharReg, characterList, charListLoopReg, charListReg, charReg, choiceList, damageDealtReg, dialogueText, diceReg, diceRollValueReg, dimensionalMapSectionList, droppedItemTraps, effectOwnerReg, effectReg, gameWinnerId, itemChoice, itemListReg, itemPrecondCheckReg, itemReg, itemUserReg, lastCardPulledReg, lastChoiceSelectionIndex, minigameTotalResults, movementsRemaining, numValueReg, playingCardChoice, playingCardDeck, playingCardListLoopReg, playingCardListReg, rngRangeValueReg1, rngRangeValueReg2, tileChoiceId, tileListLoopReg, tileListReg, tileReg, trapReg, turnCycleMinigamePlayerRankings, turnNum } from "../../store/store"
import type { Dice, EventCard, GameCharacter, Item, MapSectionLayout, MinigameResult, PlayingCard, StatusEffect, Tile, Trap } from "../../types/types"
import { getCurrentTurnCharObj } from "../char-utils"
import { getTileFromId } from "../map-utils"
import { ALL_ITEMS } from "../../constants/items"

// Store register access wrappers
export function accessFullDimensionalMapList() : MapSectionLayout[][] {
    return get(dimensionalMapSectionList)
}

// Chars
export function accessCurrentTurnChar() : GameCharacter {
    return getCurrentTurnCharObj()
}

export function accessFullCharList() : GameCharacter[] {
    return get(characterList)
}

export function accessBotCharReg() : GameCharacter {
    return get(botCharReg)
}

export function accessCharReg() : GameCharacter {
    return get(charReg)
}

export function accessCharListReg() : GameCharacter[] {
    return get(charListReg)
}

export function accessCurrentLoopChar() : GameCharacter {
    return get(charListLoopReg)
}

// Other
export function accessTurnNum() : number {
    return get(turnNum)
}

export function accessGameWinnerId() : number {
    return get(gameWinnerId)
}

export function accessChoiceRegisterIndex() : number {
    return get(lastChoiceSelectionIndex)-1
}

export function accessChoiceRegisterString() : string {
    return get(choiceList)[get(lastChoiceSelectionIndex)-1]
}

export function accessTileChoiceRegisterTile() : Tile {
    if(!getTileFromId(get(tileChoiceId) ?? 0)) console.error("accessTileChoiceRegisterTile was called despite the register being empty. Returning currentTurnChar tile as failsafe")
    return getTileFromId(get(tileChoiceId) ?? 0) ?? accessCurrentTurnChar().onTile
}

export function accessTileReg() : Tile {
    return get(tileReg)
}

export function accessTileListReg() : Tile[] {
    return get(tileListReg)
}

export function accessTileStrVals() : Record<string, string> {
    return get(tileReg).regs.strRegs ?? {}
}

export function accessTileNumVals() : Record<string, number> {
    return get(tileReg).regs.numRegs ?? {}
}

export function accessTileBoolVals() : Record<string, boolean> {
    return get(tileReg).regs.boolRegs ?? {}
}

export function accessCurrentLoopTile() : Tile {
    return get(tileListLoopReg)
}

export function accessItemChoiceRegisterItem() : Item {
    if(!get(itemChoice)) console.error("accessItemChoiceRegisterItem was called despite the register being empty. Returning d_stick as failsafe")
    return get(itemChoice) ?? {type: ALL_ITEMS["d_stick"],durability: 1,sellValue: 0}
}

export function accessNumValueReg() : number {
    return get(numValueReg)
}

export function accessRngRangeRegisterVal(registerId: number = 1) : number {
    if(registerId == 2) return get(rngRangeValueReg2)
    else return get(rngRangeValueReg1)
}

export function accessMovementsRemainingReg() : number {
    return get(movementsRemaining)
}

export function accessEffectReg() : StatusEffect {
    return get(effectReg)
}

export function accessEffStrVals() : Record<string, string> {
    return get(effectReg).type.regs.strRegs ?? {}
}

export function accessEffNumVals() : Record<string, number> {
    return get(effectReg).type.regs.numRegs ?? {}
}

export function accessEffBoolVals() : Record<string, boolean> {
    return get(effectReg).type.regs.boolRegs ?? {}
}

export function accessEffectOwnerChar() : GameCharacter {
    return get(effectOwnerReg)
}

export function accessItemReg() : Item {
    return get(itemReg)
}

export function accessItemListReg() : Item[] {
    return get(itemListReg)
}

export function accessCurrentItemOwner() : GameCharacter {
    if(!get(itemUserReg)) console.error("accessCurrentItemOwner accessed an item with no owner. Returning currentTurnChar as failsafe")
    return get(itemUserReg) ?? getCurrentTurnCharObj()
}

export function accessItemStrVals() : Record<string, string> {
    return get(itemReg).type.regs.strRegs ?? {}
}

export function accessItemNumVals() : Record<string, number> {
    return get(itemReg).type.regs.numRegs ?? {}
}

export function accessItemBoolVals() : Record<string, boolean> {
    return get(itemReg).type.regs.boolRegs ?? {}
}

export function accessPrecondItemReg() : Item {
    return get(itemPrecondCheckReg)
}

export function accessPrecondItemStrVals() : Record<string, string> {
    return get(itemPrecondCheckReg).type.regs.strRegs ?? {}
}

export function accessPrecondItemNumVals() : Record<string, number> {
    return get(itemPrecondCheckReg).type.regs.numRegs ?? {}
}

export function accessPrecondItemBoolVals() : Record<string, boolean> {
    return get(itemPrecondCheckReg).type.regs.boolRegs ?? {}
}

export function accessDamageDealtReg() {
    return get(damageDealtReg)
}

export function accessDiceReg() : Dice {
    return get(diceReg)
}

export function accessDiceRollValueReg() : number {
    return get(diceRollValueReg)
}

export function accessTrapReg() : Trap {
    return get(trapReg)
}

export function accessTrapStrVals() : Record<string, string> {
    return get(trapReg).type.regs.strRegs ?? {}
}

export function accessTrapNumVals() : Record<string, number> {
    return get(trapReg).type.regs.numRegs ?? {}
}

export function accessTrapBoolVals() : Record<string, boolean> {
    return get(trapReg).type.regs.boolRegs ?? {}
}

export function accessDroppedItemsTrapList() : Trap[] {
    return get(droppedItemTraps)
}

export function accessMinigameResults() : MinigameResult[] {
    return get(minigameTotalResults)
}

export function accessMinigamePlayerRankings() : GameCharacter[] {
    return get(turnCycleMinigamePlayerRankings)
}

export function accessLastCardPulledReg() : EventCard {
    return get(lastCardPulledReg)
}

export function accessPlayingCardDeck() : PlayingCard[] {
    return get(playingCardDeck)
}

export function accessPlayingCardListReg() : PlayingCard[] {
    return get(playingCardListReg)
}

export function accessPlayingCardChoiceReg() : PlayingCard {
    return get(playingCardChoice) ?? {suit: "spades", values: [10], pokerValues: [10], charOverride: '', largeLetter: false}
}

export function accessCurrentLoopPlayingCard() : PlayingCard {
    return get(playingCardListLoopReg)
}

export function accessDialogueCurrentLine() : string {
    return get(dialogueText)
}