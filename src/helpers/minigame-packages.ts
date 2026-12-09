import dictionaryWords from 'an-array-of-english-words'

// Checked as soon as this file is first imported, so a problem shows up straight away instead of mid-game
if (!Array.isArray(dictionaryWords)) {
    throw new Error(
        `Dictionary: 'an-array-of-english-words' did not load as an array (got ${typeof dictionaryWords}). ` +
        `Check it is installed (npm install an-array-of-english-words) and imported as a default export.`
    )
} else {
    console.log("Package 'an-array-of-english-words' loaded successfully.")
}

const ALL_WORDS = new Set<string>(dictionaryWords.filter(w => typeof w === 'string'))
if (ALL_WORDS.size === 0) throw new Error('Dictionary: the package loaded but contains no words.')

// Words of each length, built the first time that length is asked for, then kept
const byLength = new Map<number, Set<string>>()

// Every dictionary word with exactly this many letters (lower case, a-z only)
export function wordsOfLength(length: number): Set<string> {
    let words = byLength.get(length)
    if (!words) {
        const pattern = new RegExp(`^[a-z]{${length}}$`)
        words = new Set([...ALL_WORDS].filter(w => pattern.test(w)))
        if (words.size === 0) throw new Error(`Dictionary: no ${length}-letter words found.`)
        byLength.set(length, words)
    }
    return words
}

// Whether a word is in the dictionary (any length, case doesn't matter)
export function isDictionaryWord(word: string): boolean {
    return ALL_WORDS.has(word.toLowerCase())
}