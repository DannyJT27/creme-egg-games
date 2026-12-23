// Playing Card Utils

import { get } from "svelte/store"
import { playingCardPool_regular, playingCardPool_weird } from "../constants/weighted-pools"
import { playingCardDeck } from "../store/store"
import type { PlayingCard, PokerHand } from "../types/types"
import { hitChance, randomSingleElementFromBalancedList, randomSingleElementFromWeightedList } from "./rng"

const EPSILON = 1e-9 // Used for determining difference between very similar cards

export function generateDefaultPlayingCardDeck() : PlayingCard[] {
    return [
        ...generateDefaultDeckForSingleSuit("spades"),
        ...generateDefaultDeckForSingleSuit("hearts"),
        ...generateDefaultDeckForSingleSuit("clubs"),
        ...generateDefaultDeckForSingleSuit("diamonds"),
    ]
}

function generateDefaultDeckForSingleSuit(suit: string) : PlayingCard[] {
    return [
        {suit, values: [1, 11], pokerValues: [1, 14],   charOverride: 'A',  largeLetter: false, name: "Ace"},
        {suit, values: [2],     pokerValues: [2],       charOverride: '',   largeLetter: false},
        {suit, values: [3],     pokerValues: [3],       charOverride: '',   largeLetter: false},
        {suit, values: [4],     pokerValues: [4],       charOverride: '',   largeLetter: false},
        {suit, values: [5],     pokerValues: [5],       charOverride: '',   largeLetter: false},
        {suit, values: [6],     pokerValues: [6],       charOverride: '',   largeLetter: false},
        {suit, values: [7],     pokerValues: [7],       charOverride: '',   largeLetter: false},
        {suit, values: [8],     pokerValues: [8],       charOverride: '',   largeLetter: false},
        {suit, values: [9],     pokerValues: [9],       charOverride: '',   largeLetter: false},
        {suit, values: [10],    pokerValues: [10],      charOverride: '',   largeLetter: false},
        {suit, values: [10],    pokerValues: [11],      charOverride: 'J',  largeLetter: true,  name: "Jack"}, // Jack
        {suit, values: [10],    pokerValues: [12],      charOverride: 'Q',  largeLetter: true,  name: "Queen"}, // Queen
        {suit, values: [10],    pokerValues: [13],      charOverride: 'K',  largeLetter: true,  name: "King"}, // King
    ]
}

// Weird cards defined in weighted pools

export function generateNewPlayingCard(chanceForWeird: number, chanceForOddSuit: number, suitOverride?: string) : PlayingCard {
    const weird = hitChance(chanceForWeird)
    const suit = suitOverride ?? (hitChance(chanceForOddSuit) ? "pencils" : randomSingleElementFromBalancedList(["hearts", "diamonds", "spades", "clubs"]))

    return weird ? {suit, ...randomSingleElementFromWeightedList(playingCardPool_weird)} : {suit, ...randomSingleElementFromWeightedList(playingCardPool_regular)}
}

export function getPlayingCardName(c: PlayingCard, htmlColourTag: boolean = false) : string {
    const suit = c.suit.charAt(0).toUpperCase() + c.suit.slice(1)
    const str =
        (c.name ?? (c.charOverride === '' ? String(Math.max(...c.values)) : c.charOverride)) + " of " + // Char/Rank
        (htmlColourTag 
            ? "?" + suit.toUpperCase() + "[" + suit + "]" 
            : suit
        )
    return str
}

// Returns the worst case total ranks of the playing card deck. If this is too low, destroying cards will not be allowed
export function getLowestTotalCardRanks() : number {
    return get(playingCardDeck).map(c => Math.min(...c.values)).reduce((a,b)=>a+b)
}

export function getDeckSize() : number {
    return get(playingCardDeck).length
}

export function getNumberOfSuitInDeck(suit: string) : number {
    return get(playingCardDeck).filter(c => c.suit === suit).length
}

export function playingCardsEqual(c1: PlayingCard, c2: PlayingCard) : boolean {
    const sameNumbers = (x: number[], y: number[]) => x.length === y.length && x.every((v, i) => v === y[i])
    return c1.suit === c2.suit &&
        c1.charOverride === c2.charOverride &&
        c1.largeLetter === c2.largeLetter &&
        sameNumbers(c1.values, c2.values) &&
        sameNumbers(c1.pokerValues, c2.pokerValues)
}

// Poker hands for poker and balatro

export const POKER_HANDS = {

    high_card: {
        ref: "high_card",
        info: {name: "High Card",
        description: "No other hand type is valid."},
        baseBalatroChips: 5, baseBalatroMult: 1,
    },
    
    pair: {
        ref: "pair",
        info: {name: "Pair",
        description: "Two cards of the exact same rank."},
        baseBalatroChips: 10, baseBalatroMult: 2,
    },
    
    two_pair: {
        ref: "two_pair",
        info: {name: "Two Pair",
        description: "Two seperate Pairs with differing ranks."},
        baseBalatroChips: 20, baseBalatroMult: 2,
    },

    rainbow: { 
        ref: "rainbow",
        info: {name: "Rainbow",
        description: "Five cards with each a unique suit."},
        baseBalatroChips: 25, baseBalatroMult: 2,
    },

    three_of_a_kind: {
        ref: "three_of_a_kind",
        info: {name: "Three of a Kind",
        description: "Three cards of the exact same rank."},
        baseBalatroChips: 30, baseBalatroMult: 3,
    },

    straight: {
        ref: "straight",
        info: {name: "Straight",
        description: "Five unique cards in an ascending sequence with increments of 0 < i <= 1."},
        baseBalatroChips: 30, baseBalatroMult: 4,
    },

    flush: {
        ref: "flush",
        info: {name: "Flush",
        description: "Five cards of equal suit."},
        baseBalatroChips: 35, baseBalatroMult: 4,
    },

    full_house: {
        ref: "full_house",
        info: {name: "Full House",
        description: "A Pair and a Three of a Kind with differing ranks."},
        baseBalatroChips: 40, baseBalatroMult: 4,
    },

    four_of_a_kind: {
        ref: "four_of_a_kind",
        info: {name: "Four of a Kind",
        description: "Four cards of the exact same rank."},
        baseBalatroChips: 60, baseBalatroMult: 7,
    },

    rainbow_house: {
        ref: "rainbow_house",
        info: {name: "Rainbow House",
        description: "A Full House with five cards each a unique suit."},
        baseBalatroChips: 80, baseBalatroMult: 7,
    },

    straight_rainbow: {
        ref: "straight_rainbow",
        info: {name: "Straight Rainbow",
        description: "A Straight with five cards each a unique suit."},
        baseBalatroChips: 100, baseBalatroMult: 7,
    },

    straight_flush: {
        ref: "straight_flush",
        info: {name: "Straight Flush",
        description: "A Straight with five cards of equal suit."},
        baseBalatroChips: 100, baseBalatroMult: 8,
    },

    five_of_a_kind: {
        ref: "five_of_a_kind",
        info: {name: "Five of a Kind",
        description: "Five cards of the exact same rank."},
        baseBalatroChips: 120, baseBalatroMult: 12,
    },

    flush_house: {
        ref: "flush_house",
        info: {name: "Flush House",
        description: "A Full House with five cards of equal suit."},
        baseBalatroChips: 140, baseBalatroMult: 14,
    },

    rainbow_five: { 
        ref: "rainbow_five",
        info: {name: "Rainbow Five",
        description: "A Five of a Kind with five cards each a unique suit."},
        baseBalatroChips: 150, baseBalatroMult: 15,
    },

    flush_five: {
        ref: "flush_five",
        info: {name: "Flush Five",
        description: "Five exactly identical cards."},
        baseBalatroChips: 160, baseBalatroMult: 16,
    },

} satisfies Record<string, PokerHand>

export type PokerHandRef = keyof typeof POKER_HANDS
export type HandPresence = Record<PokerHandRef, boolean>

// Use this to obtain the 'priority' of a hand
export const HAND_PRIORITY = Object.fromEntries(
    (Object.keys(POKER_HANDS) as PokerHandRef[]).map((key, index) => [key, index])
) as Record<PokerHandRef, number>

export function nameOfHand(hand: PokerHandRef) : string {
    return POKER_HANDS[hand].info.name
}

export function getBestHand(presence: HandPresence | undefined) : PokerHandRef {
    if(!presence) return "high_card"

    return (Object.keys(HAND_PRIORITY) as PokerHandRef[])
        .filter(hand => presence[hand])
        .sort((a, b) => HAND_PRIORITY[b] - HAND_PRIORITY[a])[0] ?? 'high_card'
}

export function computeAllHands(cards: PlayingCard[]) : HandPresence {
    // Base flags

    const fiveCards = cards.length == 5

    // Determine suit hand presence
    const containsFlush = fiveCards && (new Set(cards.map(c => c.suit))).size == 1
    const containsRainbow = (new Set(cards.map(c => c.suit))).size == 5

    // Determine straight presence - accounts for multi-value
    const containsStraight = hand_hasStraight(cards)

    // Determine presence of rank-based hands
    const containsRankBasedHands = hand_hasMatchingRankHands(cards)

    return {
        high_card: true, // Always

        // Below includes:
        // pair
        // two_pair
        // three_of_a_kind
        // four_of_a_kind
        // five_of_a_kind
        // full_house
        ...containsRankBasedHands,

        // Base special hands
        flush: containsFlush,
        rainbow: containsRainbow,
        straight: containsStraight,

        // Hybrid hands
        rainbow_five: containsRankBasedHands.five_of_a_kind && containsRainbow,
        flush_five: containsRankBasedHands.five_of_a_kind && containsFlush,
        rainbow_house: containsRankBasedHands.full_house && containsRainbow,
        flush_house: containsRankBasedHands .full_house && containsFlush,
        straight_rainbow: containsStraight && containsRainbow,
        straight_flush: containsStraight && containsFlush,
    }
}

function hand_hasStraight(cards: PlayingCard[]): boolean {
    if (cards.length !== 5) return false

    const used = new Array<boolean>(cards.length).fill(false)
    function extendChain(usedCount: number, currentVal: number): boolean {
        if (usedCount === cards.length) return true

        for (let i = 0; i < cards.length; i++) {
            if (used[i]) continue
            for (const nextVal of cards[i].pokerValues) {
                const diff = nextVal - currentVal
                if (diff > EPSILON && diff <= 1 + EPSILON) {
                    used[i] = true
                    if (extendChain(usedCount + 1, nextVal)) return true
                    used[i] = false
                }
            }
        }
        return false
    }

    for (let i = 0; i < cards.length; i++) {
        used[i] = true
        for (const startVal of cards[i].pokerValues) {
            if (extendChain(1, startVal)) return true
        }
        used[i] = false
    }

    return false
}

// Which rank-based hands the cards can make. "Present" means contained, so four of a kind also marks
// pair and three of a kind. A hand is present if ANY choice of values for the cards makes it.
export function hand_hasMatchingRankHands(cards: PlayingCard[]): Pick<HandPresence,
    'pair' | 'two_pair' | 'three_of_a_kind' | 'four_of_a_kind' | 'five_of_a_kind' | 'full_house'> {
    const result = {
        pair: false,
        two_pair: false,
        three_of_a_kind: false,
        four_of_a_kind: false,
        five_of_a_kind: false,
        full_house: false
    }
    if (cards.length === 0 || cards.some(c => c.pokerValues.length === 0)) return result

    forEachAssignment(cards, values => {
        const g = rankGroups(values)
        const top = g[0] ?? 0
        if (top >= 2) result.pair = true
        if (top >= 3) result.three_of_a_kind = true
        if (top >= 4) result.four_of_a_kind = true
        if (top >= 5) result.five_of_a_kind = true
        if (g.filter(n => n >= 2).length >= 2) result.two_pair = true   // Two different ranks with 2+ cards
        if (top >= 3 && (g[1] ?? 0) >= 2) result.full_house = true      // A trio plus a different pair
    })

    return result
}

// Every way of giving each card one of its poker values, passed to `visit` as the list of chosen values
function forEachAssignment(cards: PlayingCard[], visit: (values: number[]) => void) {
    const chosen: number[] = new Array(cards.length)
    function pick(i: number) {
        if (i === cards.length) return visit(chosen)
        for (const v of cards[i].pokerValues) {
            chosen[i] = v
            pick(i + 1)
        }
    }
    pick(0)
}

// Rank groups for one assignment, e.g. [3, 2] for a full house. Values within epsilon count as the same rank
function rankGroups(values: number[]): number[] {
    const sorted = [...values].sort((a, b) => a - b)
    const groups: number[] = []
    let last = NaN
    for (const v of sorted) {
        if (groups.length > 0 && Math.abs(v - last) <= EPSILON) groups[groups.length - 1]++
        else groups.push(1)
        last = v
    }
    return groups.sort((a, b) => b - a) // Largest group first
}

// Wrapper for some balatro stuff outside of the minigame
export function balatroJokerlessScore(cards: PlayingCard[]) : number {
    const hand = POKER_HANDS[getBestHand(computeAllHands(cards)) ?? "high_card"]
    return (hand.baseBalatroChips + cards.map(c => Math.max(...c.values.map(v => Math.abs(v)))).reduce((a,b)=>a+b)) * hand.baseBalatroMult
}


// Below is a bunch of poker tiebreak stuff

// What a set of cards makes: the hand type, the ranks that break ties between the same type, and the total rank
export type HandResult = { hand: PokerHandRef, score: number, tiebreak: number[] }

function totalHighestPokerRanksOfCards(cards: PlayingCard[]) : number {
    return cards.map(c => Math.max(...c.pokerValues)).reduce((a,b)=>a+b)
}

// Every way of giving each card one of its poker values
function allValueAssignments(cards: PlayingCard[]): number[][] {
    let result: number[][] = [[]]
    for (const card of cards) {
        const values = [...new Set(card.pokerValues)]
        result = result.flatMap(prefix => values.map(v => [...prefix, v]))
    }
    return result
}

// Fixes Two-Pair-Flush bug addressed in V1.1.1
const GROUP_TIEBREAK_HANDS = new Set<PokerHandRef>([
    'pair', 'two_pair', 'three_of_a_kind', 'full_house', 'four_of_a_kind', 'rainbow_house', 'flush_house', 'five_of_a_kind', 'rainbow_five', 'flush_five',
])

// The ranks in order of importance: biggest groups first (a pair before the kickers), then higher ranks first.
// e.g. a pair of 8s with K, Q, J gives [8, 13, 12, 11]
function tiebreakOf(hand: PokerHandRef, values: number[]): number[] {
    const sorted = [...values].sort((a, b) => b - a)
    if (!GROUP_TIEBREAK_HANDS.has(hand)) return sorted

    // Group within EPSILON to match rankGroups for decimal ranks
    const groups: { value: number; count: number }[] = []
    for (const v of sorted) {
        const last = groups[groups.length - 1]
        if (last && Math.abs(last.value - v) <= EPSILON) last.count++
        else groups.push({ value: v, count: 1 })
    }
    return groups
        .sort((a, b) => b.count - a.count || b.value - a.value)
        .map(g => g.value)
}

// Positive if a is the better result, negative if b is, 0 for an exact tie
export function compareHandResults(a: HandResult, b: HandResult): number {
    const byType = HAND_PRIORITY[a.hand] - HAND_PRIORITY[b.hand]
    if (byType !== 0) return byType
    for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
        const x = a.tiebreak[i] ?? -Infinity
        const y = b.tiebreak[i] ?? -Infinity
        if (x !== y && Math.abs(x - y) > EPSILON) return x > y ? 1 : -1
    }
    return 0
}

// The best result for up to 5 cards, trying every way of choosing their poker values
function evaluateFiveOrFewer(cards: PlayingCard[]): HandResult {
    let best: HandResult | undefined = undefined
    for (const values of allValueAssignments(cards)) {
        const fixed = cards.map((c, i) => ({ ...c, pokerValues: [values[i]] }))
        const hand = getBestHand(computeAllHands(fixed))
        const candidate: HandResult = {
            hand,
            score: values.reduce((a, b) => a + b, 0),
            tiebreak: tiebreakOf(hand, values),
        }
        if (best === undefined || compareHandResults(candidate, best) > 0) best = candidate
    }
    return best as HandResult
}

export function findBestHandFromLargerCardSet(cards: PlayingCard[]) : HandResult {
    if (cards.length <= 5) return evaluateFiveOrFewer(cards)

    // Cycle through all possible sets of 5 cards (X choose 5, where X is total cards)
    // Each index is always higher than the one before it, so every set of 5 is only visited once
    const n = cards.length
    let best: HandResult | undefined = undefined

    for (let a = 0; a < n - 4; a++) {
        for (let b = a + 1; b < n - 3; b++) {
            for (let c = b + 1; c < n - 2; c++) {
                for (let d = c + 1; d < n - 1; d++) {
                    for (let e = d + 1; e < n; e++) {
                        const result = evaluateFiveOrFewer([cards[a], cards[b], cards[c], cards[d], cards[e]])
                        if (best === undefined || compareHandResults(result, best) > 0) best = result
    }}}}}

    return best as HandResult
}