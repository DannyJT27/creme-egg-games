import { Howl } from 'howler'
import { songStack, musicVolumeModifier  } from '../store/store'

// MUSIC CREDITS:

// Start Menu
// menu: Press Start - Professor Creepshow
// final_cutscene: What I've Done - Linkin Park

// Map sections
// field: Gleba 1 / Bioengineering - Factorio: Space Age OST
// stronghold: The End - C418 (cut)
// backrooms: Chthonic Symphony - Akira Yamaoka
// casino: Celestial Theme - Balatro OST
// dance: Dance Cracker - Miside OST (slowed to x0.95)
// desert: Desert - Terraria OST
// glass: Long Way Down... - OMORI OST
// twilight: Enchanter - Glint
// hell: Into Darkness - Obsession OST (slowed to x0.9)
// super_hell: Hell Sirens - Caretaker (slowed to x0.75)
// end: eye of ra - purc

// Minigames (non-obvious ones)
// minigame_menu: Spectrum Skin Bundle Theme - VALORANT X Zedd
// blackjack: Dungeons and Degenerate Gamblers Menu Theme
// coordinates_theme: Helldivers Ship Idle Theme
// countdown_theme: 8 out of 10 Cats does Countdown Theme
// coyote_theme: Crystal River - Koraii
// imposter_theme: Among Us Menu Theme
// thinker: Light no Theme - Death Note
// limbo_theme: Isolation
// luggage_theme: Portal - Stop What Are You Doing
// poker_theme: Suiri - Death Note
// russian_roulette_theme: Buckshot Roulette Menu Theme
// steps_theme: Grand Live Training 2 - Umamusume OST
// wordle_theme: Stal - C418

// Config
const MUSIC_VOLUME = 0.5 // Make sure music volumes are consistent throughout cuz they don't have individual modifiers.
const FADE_MS = 750
const VOLUME_CHANGE_MS = 100 // Short ramp when the modifier changes, so sliders don't click or jump
let volumeModifier = 100 // Mirrors musicVolumeModifier (0-100)

function targetVolume(): number {
    return MUSIC_VOLUME * (Math.max(0, Math.min(100, volumeModifier)) / 100) 
}
 
// Applies a new modifier to the song that's currently playing. Fading-out songs are
// already heading to 0, and later fade-ins read targetVolume(), so they need nothing.
function updateVolume(modifier: number) {
    volumeModifier = modifier
    if (!activeSong) return
    const track = tracks.get(activeSong)
    track?.howl.fade(track.howl.volume(), targetVolume(), VOLUME_CHANGE_MS)
}

function musicDirectory(song: string): string {
    return `/src/assets/music/${song}.mp3`
}

// Tracks
type Track = {
    howl: Howl
    stopTimer?: ReturnType<typeof setTimeout> // Set while the track is fading out
}

const tracks = new Map<string, Track>()
let activeSong: string | undefined
let songsInStack = new Set<string>()

function getTrack(song: string): Track {
    let track = tracks.get(song)
    if (!track) {
        track = { howl: new Howl({ src: [musicDirectory(song)], loop: true, volume: 0 }) }
        tracks.set(song, track)
    }
    return track
}

function fadeIn(song: string) {
    const track = getTrack(song)
    clearTimeout(track.stopTimer) // Cancel a pending pause/stop from an earlier fade out
    track.stopTimer = undefined
    if (!track.howl.playing()) track.howl.play() // Resumes from where it was paused
    track.howl.fade(track.howl.volume(), targetVolume(), FADE_MS)
}

function fadeOut(song: string) {
    const track = tracks.get(song)
    if (!track) return
    clearTimeout(track.stopTimer)
    track.howl.fade(track.howl.volume(), 0, FADE_MS)
    track.stopTimer = setTimeout(() => {
        track.stopTimer = undefined
        if (songsInStack.has(song)) track.howl.pause() // Still in the stack: pause so it resumes from the same spot later.
        else track.howl.stop() // Removed from the stack: stop, so it starts from the beginning if it's added again.
    }, FADE_MS)
}

// Stack
function update(stack: { song: string; prio: number }[]) {
    songsInStack = new Set(stack.map(s => s.song))

    // Highest priority wins; on a tie, the most recently added entry wins
    let top: { song: string; prio: number } | undefined
    for (const entry of stack) {
        if (!top || entry.prio >= top.prio) top = entry
    }

    if (top?.song !== activeSong) {
        const previous = activeSong
        activeSong = top?.song
        if (previous) fadeOut(previous)
        if (activeSong) fadeIn(activeSong)
    }

    // Songs that were paused in the background and have since left the stack get reset
    for (const [song, track] of tracks) {
        if (song !== activeSong && !songsInStack.has(song) && !track.stopTimer) track.howl.stop()
    }
}

// Add a song to the stack. If it's already in the stack, its priority is updated instead of duplicating it.
export function addMusic(song: string, prio: number) {
    songStack.update(stack => [...stack.filter(s => s.song !== song), { song, prio }])
}
 
// Remove a song from the stack. Does nothing if it isn't there.
export function removeMusic(song: string) {
    songStack.update(stack => stack.filter(s => s.song !== song))
}

// Function to actually start the stack
export function initMusic() {
    const unsubVolume = musicVolumeModifier.subscribe(updateVolume)
    const unsubStack = songStack.subscribe(update)
    return () => {
        unsubVolume()
        unsubStack()
    }
}