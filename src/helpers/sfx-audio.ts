import { Howl } from 'howler'
import { waitSeconds } from './action-utils/action-utils'

// SFX Definition
const DIR = "/src/assets/sfx/"
const DIR_BOTS = DIR + "bots/"
const DIR_CARDS = DIR + "cards/"
const DIR_DICE = DIR + "dice/"
const DIR_ITEMS = DIR + "items/"
const DIR_MINIGAMES = DIR + "minigames/"
const DIR_TILES = DIR + "tiles/"
const DIR_TRAPS = DIR + "traps/"

const sounds: Record<string, Howl> = {
    // Bots
    beetle:         new Howl({ src: [DIR_BOTS + 'beetle.ogg'] }),
    flap:           new Howl({ src: [DIR_BOTS + 'flap.ogg'] }),
    heavywalk:      new Howl({ src: [DIR_BOTS + 'heavywalk.ogg'] }),
    warden_charge:  new Howl({ src: [DIR_BOTS + 'warden_charge.ogg'] }),
    warden_shot:    new Howl({ src: [DIR_BOTS + 'warden_shot.ogg'] }),

    // Cards
    blessing:       new Howl({ src: [DIR_CARDS + 'blessing.ogg'] }),
    cataclysm:      new Howl({ src: [DIR_CARDS + 'cataclysm.ogg'] }),
    card_flip:      new Howl({ src: [DIR_CARDS + 'card_flip.ogg'] }),
    curse:          new Howl({ src: [DIR_CARDS + 'curse.ogg'] }),
    havoc:          new Howl({ src: [DIR_CARDS + 'havoc.ogg'] }),
    retrigger:      new Howl({ src: [DIR_CARDS + 'retrigger.ogg'] }),
    voice:          new Howl({ src: [DIR_CARDS + 'voice.ogg'] }),
    whoosh_small:   new Howl({ src: [DIR_CARDS + 'whoosh_small.ogg'] }),

    // Dice
    contract:       new Howl({ src: [DIR_DICE + 'contract.ogg'] }),
    cosmic:         new Howl({ src: [DIR_DICE + 'cosmic.ogg'] }),
    dicegone:       new Howl({ src: [DIR_DICE + 'dicegone.ogg'] }),
    dicehit:        new Howl({ src: [DIR_DICE + 'dicehit.ogg'] }),
    dicehitneg:     new Howl({ src: [DIR_DICE + 'dicehitneg.ogg'] }),
    foil:           new Howl({ src: [DIR_DICE + 'foil.ogg'] }),
    glass:          new Howl({ src: [DIR_DICE + 'glass.ogg'] }),
    glasshit:       new Howl({ src: [DIR_DICE + 'glasshit.ogg'] }),
    holographic:    new Howl({ src: [DIR_DICE + 'holographic.ogg'] }),
    jackpot:        new Howl({ src: [DIR_DICE + 'jackpot.ogg'] }),
    limitless:      new Howl({ src: [DIR_DICE + 'limitless.ogg'] }),
    movementfx:     new Howl({ src: [DIR_DICE + 'movementfx.ogg'] }),
    polychrome:     new Howl({ src: [DIR_DICE + 'polychrome.ogg'] }),
    roll:           new Howl({ src: [DIR_DICE + 'roll.ogg'] }),
    tungsten:       new Howl({ src: [DIR_DICE + 'tungsten.ogg'] }),

    // Items
    arc_expl:       new Howl({ src: [DIR_ITEMS + 'arc_expl.ogg'] }),
    arc_hit:        new Howl({ src: [DIR_ITEMS + 'arc_hit.ogg'] }),
    awp:            new Howl({ src: [DIR_ITEMS + 'awp.ogg'] }),
    band:           new Howl({ src: [DIR_ITEMS + 'band.ogg'] }),
    bathbomb:       new Howl({ src: [DIR_ITEMS + 'bathbomb.ogg'] }),
    benthic:        new Howl({ src: [DIR_ITEMS + 'benthic.ogg'] }),
    block:          new Howl({ src: [DIR_ITEMS + 'block.ogg'] }),
    bomb_beep:      new Howl({ src: [DIR_ITEMS + 'bomb_beep.ogg'] }),
    crow:           new Howl({ src: [DIR_ITEMS + 'crow.mp3'] }), // IS AN MP3
    deagle:         new Howl({ src: [DIR_ITEMS + 'deagle.ogg'] }),
    dog:            new Howl({ src: [DIR_ITEMS + 'dog.ogg'] }),
    drink:          new Howl({ src: [DIR_ITEMS + 'drink.ogg'] }),
    ear_ringing:    new Howl({ src: [DIR_ITEMS + 'ear_ringing.ogg'] }),
    eat:            new Howl({ src: [DIR_ITEMS + 'eat.ogg'] }),
    enchant:        new Howl({ src: [DIR_ITEMS + 'enchant.ogg'] }),
    gauntlet:       new Howl({ src: [DIR_ITEMS + 'gauntlet.ogg'] }),
    headshot:       new Howl({ src: [DIR_ITEMS + 'headshot.ogg'] }),
    he_grenade:     new Howl({ src: [DIR_ITEMS + 'he_grenade.ogg'] }),
    knife:          new Howl({ src: [DIR_ITEMS + 'knife.ogg'] }),
    knife_stab:     new Howl({ src: [DIR_ITEMS + 'knife_stab.ogg'] }),
    m4a4:           new Howl({ src: [DIR_ITEMS + 'm4a4.ogg'] }),
    mag7:           new Howl({ src: [DIR_ITEMS + 'mag7.ogg'] }),
    p90:            new Howl({ src: [DIR_ITEMS + 'p90.ogg'] }),
    pack_open:      new Howl({ src: [DIR_ITEMS + 'pack_open.ogg'] }),
    parry:          new Howl({ src: [DIR_ITEMS + 'parry.mp3'] }), // IS AN MP3
    phone_ring:     new Howl({ src: [DIR_ITEMS + 'phone_ring.mp3'] }), // IS AN MP3
    porsche:        new Howl({ src: [DIR_ITEMS + 'porsche.ogg'] }),
    recycle:        new Howl({ src: [DIR_ITEMS + 'recycle.ogg'] }),
    scope:          new Howl({ src: [DIR_ITEMS + 'scope.ogg'] }),
    scout:          new Howl({ src: [DIR_ITEMS + 'scout.ogg'] }),
    sparkle:        new Howl({ src: [DIR_ITEMS + 'sparkle.ogg'] }),
    smoke:          new Howl({ src: [DIR_ITEMS + 'smoke.ogg'] }),
    soulbond:       new Howl({ src: [DIR_ITEMS + 'soulbond.ogg'] }),
    thammer_charge: new Howl({ src: [DIR_ITEMS + 'thammer_charge.ogg'] }),
    thammer_smash:  new Howl({ src: [DIR_ITEMS + 'thammer_smash.ogg'] }),
    timeshift:      new Howl({ src: [DIR_ITEMS + 'timeshift.ogg'] }),
    tp_terraria:    new Howl({ src: [DIR_ITEMS + 'tp_terraria.mp3'] }), // IS AN MP3
    usps:           new Howl({ src: [DIR_ITEMS + 'usps.ogg'] }),
    yay:            new Howl({ src: [DIR_ITEMS + 'yay.ogg'] }),
    yoggsaron:      new Howl({ src: [DIR_ITEMS + 'yoggsaron.ogg'] }),

    // Minigame
    card_shuffle:   new Howl({ src: [DIR_MINIGAMES + 'card_shuffle.ogg'] }),
    chips:          new Howl({ src: [DIR_MINIGAMES + 'chips.ogg'] }),
    game_start:     new Howl({ src: [DIR_MINIGAMES + 'game_start.ogg'] }),
    gun_click:      new Howl({ src: [DIR_MINIGAMES + 'gun_click.ogg'] }),
    gun_turn:       new Howl({ src: [DIR_MINIGAMES + 'gun_turn.ogg'] }),
    plusmult:       new Howl({ src: [DIR_MINIGAMES + 'plusmult.ogg'] }),
    select:         new Howl({ src: [DIR_MINIGAMES + 'select.ogg'] }),
    sonar_ping:     new Howl({ src: [DIR_MINIGAMES + 'sonar_ping.mp3'] }), // IS AN MP3
    win:            new Howl({ src: [DIR_MINIGAMES + 'win.mp3'] }), // IS AN MP3

    // Tiles
    cshrine:        new Howl({ src: [DIR_TILES + 'cshrine.ogg'] }),
    dimension:      new Howl({ src: [DIR_TILES + 'dimension.ogg'] }),
    end_eye:        new Howl({ src: [DIR_TILES + 'end_eye.mp3'] }), // IS AN MP3
    jumppad:        new Howl({ src: [DIR_TILES + 'jumppad.ogg'] }),
    glasstile:      new Howl({ src: [DIR_TILES + 'glasstile.ogg'] }),
    iraferox:       new Howl({ src: [DIR_TILES + 'iraferox.ogg'] }),

    // Traps
    arm_trap:       new Howl({ src: [DIR_TRAPS + 'arm_trap.ogg'] }),
    hypno:          new Howl({ src: [DIR_TRAPS + 'hypno.ogg'] }),
    jump_pad:       new Howl({ src: [DIR_TRAPS + 'jump_pad.ogg'] }),
    landmine:       new Howl({ src: [DIR_TRAPS + 'landmine.ogg'] }),
    legos:          new Howl({ src: [DIR_TRAPS + 'legos.ogg'] }),
    slip:           new Howl({ src: [DIR_TRAPS + 'slip.ogg'] }),
    spike_trap:     new Howl({ src: [DIR_TRAPS + 'spike_trap.ogg'] }),

    // Misc
    alert:          new Howl({ src: [DIR + 'alert.ogg'] }),
    balatrohit:     new Howl({ src: [DIR + 'balatrohit.ogg'] }),
    bell:           new Howl({ src: [DIR + 'bell.ogg'] }),
    bone_crack:     new Howl({ src: [DIR + 'bone_crack.ogg'] }),
    boing:          new Howl({ src: [DIR + 'boing.ogg'] }),
    char_died:      new Howl({ src: [DIR + 'char_died.ogg'] }),
    damage_taken:   new Howl({ src: [DIR + 'damage_taken.ogg'] }), // General damage with no specific sound effect
    death_bell:     new Howl({ src: [DIR + 'death_bell.ogg'] }),
    diagnosis:      new Howl({ src: [DIR + 'diagnosis.ogg'] }),
    ding:           new Howl({ src: [DIR + 'ding.ogg'] }),
    event:          new Howl({ src: [DIR + 'event.mp3'] }), // IS AN MP3
    explosion:      new Howl({ src: [DIR + 'explosion.ogg'] }),
    fail:           new Howl({ src: [DIR + 'fail.ogg'] }), // Boo-womp
    freeze:         new Howl({ src: [DIR + 'freeze.ogg'] }),
    gun:            new Howl({ src: [DIR + 'gun.ogg'] }),
    heal:           new Howl({ src: [DIR + 'heal.ogg'] }),
    lightning:      new Howl({ src: [DIR + 'lightning.ogg'] }),
    lobotomy:       new Howl({ src: [DIR + 'lobotomy.ogg'] }),
    money:          new Howl({ src: [DIR + 'money.ogg'] }),
    muffled_boom:   new Howl({ src: [DIR + 'muffled_boom.mp3'] }), // IS AN MP3
    mult:           new Howl({ src: [DIR + 'mult.mp3'] }), // IS AN MP3
    plague:         new Howl({ src: [DIR + 'plague.ogg'] }),
    shrine:         new Howl({ src: [DIR + 'shrine.ogg'] }),
    slash:          new Howl({ src: [DIR + 'slash.ogg'] }),
    spark:          new Howl({ src: [DIR + 'spark.ogg'] }),
    talk:           new Howl({ src: [DIR + 'talk.mp3'] }), // IS AN MP3
    teleport:       new Howl({ src: [DIR + 'teleport.ogg'] }),
    walk:           new Howl({ src: [DIR + 'walk.ogg'] }),
    whoosh:         new Howl({ src: [DIR + 'whoosh.ogg'] }),
    whoosh_up:      new Howl({ src: [DIR + 'whoosh_up.ogg'] }),
}

export type AudioRef = keyof typeof sounds

export function playSoundEffect(name: AudioRef, volume: number = 1, rate: number = 1) {
    if(!sounds[name]) {
        console.error("Unknown sound effect '" + name + "', check that you remembered to add it to the record.")
        return
    }
    sounds[name].volume(volume)
    sounds[name].rate(rate)
    sounds[name].play()
}

export async function playSoundEffectAndWait(name: AudioRef, volume: number = 1, rate: number = 1) {
    playSoundEffect(name, volume, rate)
    await waitSeconds(sounds[name].duration() / rate)
}

export function transitionGlobalVolume(targetVolume: number, durationMs: number) {
    const startVolume = Howler.volume() as number
    const startTime = performance.now()

    const tick = () => {
        const elapsed = performance.now() - startTime
        const progress = Math.min(elapsed / durationMs, 1)
        Howler.volume(startVolume + (targetVolume - startVolume) * progress)
        if (progress < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
}