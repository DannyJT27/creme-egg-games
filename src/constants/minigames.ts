// Handles the metadata for minigames

import type { Minigame } from "../types/types"

// TBC:
// Trivia should be reworked to instead be a large collection of packs that is used by multiple minigames.
// The packs will track whether they've been used this game in order to avoid being picked again.

// 1P:
// Trivia - Speed: answer a set number of questions in a given time from 3 trivia packs, with the option to skip.
// Trivia - Pass: get at least 6 out of 10 questions correct without skips. Give some Millionaire options like 50/50 maybe.

// 2P:
// Trivia - Duel: gain score for correct answers, use discord bot for answers
// ^ maybe a buzzer system with discord soundboard to get answers for yourself instead?

// 4P:
// Kahoot: similar concept to duel, but time also matters, gaining more score the faster your answer is.
export const ALL_MINIGAMES = { 


    // 1P

    balatro: {
        ref: "balatro", category: "solo", info: {name: "Balatro", 
        quip: "Reach a minimum score in 4 hands using the rules of Balatro.",
        description:
        `<i><b>"Too bad these chips are all virtual..."</i></b>

        You have ?RARE[4 Hands] and ?LEGENDARY[3 Discards] to score <b>4000 points</b> based on the rules of Balatro.
        Score is gained through playing <b>poker hands</b>. Rarer hands = more score.
        <b>Please speak up now if you want a more detailed explanation</b>.

        To help reach this target, you will be given 2 Jokers from a choice of 5.
        Note that not every Balatro joker is available in this rendition of the game. It's only a single minigame after all.

        This game makes use of the ?DECK[Custom Playing Card Deck] rather than a normal 52 playing card set.
        You can view the full deck during gameplay if needed.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        customDeck: true,

        character: "jimbo",
        colourScheme: {cols: ["#be6767", "#b05e83", "#7f4c9d", "#44428b"], dir: -33},
    },

    blackjack: {
        ref: "blackjack", category: "solo", info: {name: "Blackjack", 
        quip: "Challenge the house at multiple rounds of Blackjack.",
        description:
        `<i><b>"You know what they say, the house always wins!"</i></b>

        Play a round of Blackjack with Jimbo as the dealer.
        Surely you know the base rules of Blackjack. If not, google it, that should explain it better than here.

        <i>This game makes use of the ?DECK[Custom Playing Card Deck] rather than a normal 52 playing card set.
        You can view the full deck during gameplay if needed.</i>

        You will receive 10 points on a win, and -10 points on a tie/loss.
        <i>A running total will be collected over <b>5 Rounds</b></i>.

        Minimum Buy In per Round: ?MONEY[$10] or ?MONEY[10% of your total Money] (whichever is higher)
        You gain back <b>double</b> your buy-in on a win, but lose it all on a loss or tie.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 5,
        enforceAllRounds: false,
        affectsMoney: true,
        customDeck: true,

        character: "jimbo",
        colourScheme: {cols: ["#ffb4b4", "#997f7f", "#726272", "#40434b"], dir: 11},
    },

    // case unboxing solo

    countdown_numbers_solo: {
        ref: "countdown_numbers_solo", category: "solo", info: {name: "Countdown - Numbers", 
        quip: "Reach the final solution with six random numbers.",
        description:
        `<i><b>"Your time starts... now."</i></b>

        Jimmy Carr will present you with a 3-digit target number, and your task is to <b>find an equation that solves to it</b>.

        You will be given 6 numbers to use for this equation. Each number can <b>only be used once</b>, and you don't need to use every number.
        The only operations you can use are +, -, x, and /.
        
        You will be given <b>60 seconds</b> to produce an answer. If your equation is valid, you win.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 1,
        enforceAllRounds: true,

        character: "jimmy_carr",
        colourScheme: {cols: ["#b4b5ff", "#66a3d8", "#44a6d7", "#5375d1"], dir: -60},
    },

    limbo_keys_solo: {
        ref: "limbo_keys_solo", category: "solo", info: {name: "LIMBO Keys", 
        quip: "Pick the right key after a sequence of fast shuffles.",
        description:
        `<i><b>"F O C U S."</i></b>

        Eight keys will be displayed in a grid, with one of them being chosen as the <b>target key to follow</b>.

        Once ready, the keys will quickly begin to <b>shuffle around</b> in random patterns.
        You must track the target key until the very end, where you will then be asked to choose the correct one.
        
        Simply pick the correct target key to win.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 1,
        enforceAllRounds: true,

        character: "mr_dash",
        colourScheme: {cols: ["#7a7dff", "#d37aff", "#ff7ac5", "#f47aff"], dir: -129},
    },

    // ride_the_bus

    thinking_of_a_number: {
        ref: "thinking_of_a_number", category: "solo", info: {name: "The Thinker's Challenge", 
        quip: "Guess the number that the Thinker has conjured.",
        description:
        `<i><b>"I'm thinking of a number..."</i></b>

        The Thinker will choose a number from <b>1 to 80 inclusive</b>, and your task is to guess this number. 
        Each guess you make, you will be told whether The Thinker's number is <b>higher or lower</b> than your guess.
        
        Optimal strategy will always get you an exact answer in at most 7 moves. The Thinker is generous enough to grant one extra.
        Guess his number within 8 tries, and <b>you win</b>.

        Yet, there is a catch. Out of the first 7 guesses that give you a higher/lower answer, <b>one of them will be a lie</b>.
        This will be chosen at random, and you must be ready to have a final answer by that 8th guess despite the uncertainty in what you are told.

        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 1,
        enforceAllRounds: true,

        character: "the_thinker",
        colourScheme: {cols: ["#fe6161", "#ffa1a1", "#ff7171", "#ff3c3c"], dir: 60},
    },

    wordle: {
        ref: "wordle", category: "solo", info: {name: "WORDLE", 
        quip: "Determine the target word based on the letters of guesses.",
        description:
        `<i><b>"MYRRH."</i></b>

        Default Wordle Rules, with the exception of answers being from a <b>custom word selection</b>.
        This selection was written by me. The word might not be in the dictionary, instead being a joke of sorts from ?CREME[Creme Egg].

        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        requiresLibrary: true,

        character: "wordle",
        colourScheme: {cols: ["#6f8969", "#7c906b", "#88935e", "#9d9767"], dir: 60},
    },

    // 2P

    // amnesiac_noughts_and_crosses (each player has 3 icons at most, removing one when another is placed)

    // balloon_blowing_vs (balloon is more likely to explode with each blow, players take turns to do as many as they choose)

    // carrot_in_a_box

    // case_battle_vs

    // coin_flip

    // connect_four

    // countdown_numbers_vs

    // higher_lower (number game where they race to guess the others number with higher lower hints)

    // odds_on (prompt number from 1 to x, going lower with alternating loser on each turn)

    // rps

    // rps_philosophical (say they both lose slightly with a tie, then discuss plan)

    // timer_guessing (closest to correct time based on sound queue)

    // yahtzee


    
    // All P

    // case_battle_ffa

    coordinates: {
        ref: "coordinates", category: "all_players", info: {name: "Incoordination", 
        quip: "Avoid standing too close to another player to survive.",
        description:
        `<i><b>"Sending in an Eagle."</i></b>

        For reasons beyond your knowledge, a Helldiver has been tasked with <b>eliminating you all</b>.
        Intel informs you that he has sonar equipment and a few strafing runs at the ready.
        Fortunately, he <b>doesn't have enough firepower to kill all of you</b>.
        
        Each turn, <i>you will be asked to direct message your exact X and Y coordinates to the Creme Egg Discord Bot.</i>
        The grid is <b>100 units wide and 100 units tall</b>. X and Y values can be from 1 to 100 inclusive.

        Once answers come through, the Helldiver will evaluate his options strategically.
        He will then proceed to <b>kill the two characters closest to eachother</b>.
        If there's a tie, he'll use alternative means to kill everyone involved instead.

        Each turn that you <b>survive gives +2 points</b>. You gain an <b>extra +3 points if you are the last survivor</b>.
        <i>A running total will be collected over <b>3 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 3,
        enforceAllRounds: false,
        requiresDiscord: true,
        allowBots: true,

        character: "helldiver",
        colourScheme: {cols: ["#979436", "#5d5c31", "#8d8c5d", "#b6b35b"], dir: 20},
    },

    countdown_words: {
        ref: "countdown_words", category: "all_players", info: {name: "Countdown - Letters", 
        quip: "Respond with the longest word using only the letters given.",
        description:
        `<i><b>"It's already a word... Tnetennba."</i></b>

        As a group you will be asked to choose <b>9 letters</b>, a random player each time deciding whether to get a <b>vowel</b> or a <b>consonant</b>.
        Jimmy Carr will then start the 60-second timer, and players will need to find the <b>longest valid word with the letters given</b>.
        
        Valid words abide to the following rules:
        1. <b>They use only the letters given, with each present letter used at most once each</b>.
        2. <b>The word is in the English Dictionary</b> (more specifically, the Letterpress word list, used mainly for Scrabble).
        Note that rule #2 <b>prevents the acceptance of most proper nouns</b>, such as country names.
        
        <i>You will be asked to direct message your answers to the Creme Egg Discord Bot.</i>
        Upon the 60-second timer ending, the bot will read your <b>last 5 messages</b> and analyse those answers.
        In each message, only the <b>first written word</b> will be analysed.

        You will ONLY receive points for your <b>longest valid word</b>. 9-letter words are worth <b>double points</b>.
        <i>A running total will be collected over <b>3 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 3,
        enforceAllRounds: false,
        requiresDiscord: true,
        requiresLibrary: true,

        character: "jimmy_carr",
        colourScheme: {cols: ["#9e9fdb", "#4d8fc9", "#3b82a5", "#5871b6"], dir: 60},
    },

    coyote: {
        ref: "coyote", category: "all_players", info: {name: "コヨーテ (Coyote)", 
        quip: "Guess the total of everyone's cards without seeing your own.",
        description:
        `<i><b>"コヨーテである."</i></b>

        Each player will be given a card from a <b>Special Deck</b> (not the ?DECK[Custom Deck]).
        This <b>Special Deck</b> contains mostly numbers, as well as some unique effect cards explained in-game.

        The game revolves around the <b>total of all cards in play</b>. The catch is that you will be shown everyone's card, 
        <b>except for your own</b>. No-one will know the true total, and will only be able to assume it based on other players' cards.

        A counter will start at 0, and players will take it in turns to increase it by at least 1 (whole numbers only).
        At any point in time, a player can call <b>"Coyote"</b>. Upon doing so, the <b>true total will be revealed</b>.
        You should only call <b>"Coyote"</b> when you believe the previous player increased the counter above the true total.
        
        A correct <b>"Coyote"</b> call will give 10 points, and the player who bluffed will get -6 points.
        A false <b>"Coyote"</b> call will give -10 points, and the accused player will get +4 points.
        Additionally, increasing the counter by 4 or more in a single turn scores 2 points.
        <i>A running total will be collected over <b>4 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 5,
        enforceAllRounds: false,
        requiresDiscord: true,

        character: "orfevre",
        colourScheme: {cols: ["#af9776", "#d2c56f", "#dac663", "#e1ab61"], dir: -19},
    },

    hairy_chest: {
        ref: "coyote", category: "all_players", info: {name: "The Hairy Chest", 
        quip: "Aim to place third in the ranking of chosen numbers.",
        description:
        `<i><b>"First is the worst... second is the best..."</i></b>

        This game consists of exactly <b>4 sequential turns</b>. 
        Each turn, every player will be asked to choose any <b>whole number from 1 to 10000 inclusive</b>.
        You can change your number each turn, or you can keep putting the same number over and over. It's up to you.

        After each turn, The Thinker will <b>reveal vague information about the current standings</b>.
        Maybe he'll reveal the numbers in 2nd and 4th place, or perhaps the top three. Use these rounds to <b>gather information</b>.

        Upon the end of the fourth and final turn, The Thinker will reveal the final rankings.
        <b>These rankings are based SOLELY on the final turns' inputted numbers</b>.

        The player with the <b>third highest number</b> will score 35 points. <b>2nd and 4th</b> will get 16 points. 
        For higher player counts, point rewards will decay logarithmically further down the rankings.
        However, <b>1st place and last place will always gain 0 points</b>.
        <i>A running total will be collected over <b>3 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 3,
        enforceAllRounds: true,
        requiresDiscord: true,

        character: "the_thinker",
        colourScheme: {cols: ["#c56060", "#d7749d", "#b26c9a", "#aa8a8e"], dir: -79},
    },

    imposter_categories: {
        ref: "imposter_categories", category: "all_players", info: {name: "Imposter - Categories", 
        quip: "Determine who in the group wasn't given the theme.",
        description:
        `<i><b>"Imma go real niche here... if you know you know."</i></b>

        At the start of the game, <b>one random player is secretly labelled as the imposter</b>.
        After this, a <b>theme</b> will also be chosen at random, and told to <b>everyone EXCEPT the imposter</b>.
        The imposter will only be given a <b>generic clue</b> towards what the theme is.

        The game will then commence, consisting of <b>2 full cycles of individual turns</b>.
        On your turn, you will be asked to say <b>any word that related to the theme (no repeats allowed)</b>.
        You need to ensure the word you say can be linked to the theme by others, but isn't too obvious to aid the imposter.

        After every player has had 2 turns, everyone will be asked to <b>choose which character they think was the imposter</b>.
        <i>You will be asked to direct message your answer to the Creme Egg Discord Bot.</i>

        The <b>imposter</b> will score from 0 to 15 points, scaling with the <b>percentage of players who didn't vote for them</b>.
        Other players will all gain 3 points <b>if the imposter is the most voted</b>, and 5 points personally for a <b>correct vote</b>.
        <i>A running total will be collected over <b>3 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 3,
        enforceAllRounds: false,
        requiresDiscord: true,

        character: "mongus",
        colourScheme: {cols: ["#6aad93", "#6a99ad", "#6a7fad", "#6aad98"], dir: 33},
    },

    /*imposter_numbers: {
        ref: "imposter_numbers", category: "all_players", info: {name: "Imposter - Numbers", 
        quip: "Determine who in the group wasn't asked a different question.",
        description:
        `<i><b>"Yes I do in fact brush my teeth 736 times a week."</i></b>

        At the start of the game, <b>one random player is secretly labelled as the imposter</b>.
        After this, a <b>question</b> will also be chosen at random. All possible questions require <b>whole numbers as answers</b>.
        Everyone will be sent this question EXCEPT the imposter, who will get a different question unknowingly.

        Once everyone has answered, <b>individual answers will be revealed</b> alongside the actual question.
        As a group, you will need to determine who was given a different question based on the answers.
        Ensure that you answer truthfully, as you will need to defend your answer if interrogated.

        <i>Question answers and votes will be directly messaged to the Creme Egg Discord Bot.</i>

        The <b>imposter</b> will score from 0 to 20 points, scaling with the <b>percentage of players who didn't vote for them</b>.
        Other players will all gain 3 points <b>if the imposter is the most voted</b>, and 5 points personally for a <b>correct vote</b>.
        <i>A running total will be collected over <b>5 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 5,
        enforceAllRounds: true,
        requiresDiscord: true,

        character: "mongus",
        colourScheme: {cols: ["#ad776a", "#ad916a", "#ada56a", "#ad916a"], dir: -33},
    },*/

    limbo_keys_ffa: {
        ref: "limbo_keys_ffa", category: "all_players", info: {name: "LIMBO Keys", 
        quip: "Pick the right key after a sequence of fast shuffles.",
        description:
        `<i><b>"F O C U S."</i></b>

        Eight keys will be displayed in a grid, with one of them being chosen as the <b>target key to follow</b>.

        Once ready, the keys will quickly begin to <b>shuffle around</b> in random patterns.
        You must track the target key until the very end, where you will then be asked to choose the correct one.

        <i>You will be asked to direct message your answer to the Creme Egg Discord Bot.</i>
        
        Pick the <b>correct key</b> to score 5 Points. An <b>extra 16 points will be evenly distributed across all correct pickers</b>.
        <i>A running total will be collected over <b>6 Rounds</b></i>.
        
        Click 'Practice' to try 1 Round of this Minigame with no scoring, cost, or rewards.`
        },
        maxRounds: 4,
        enforceAllRounds: true,
        requiresDiscord: true,

        character: "mr_dash",
        colourScheme: {cols: ["#7a7dff", "#d37aff", "#ff7ac5", "#f47aff"], dir: -129},
    },

    luggage_restrictions: {
        ref: "luggage_restrictions", category: "all_players", info: {name: "Luggage Restrictions", 
        quip: "Find an object that abides to the unknown rule.",
        description:
        `<i><b>"I wish to bring a Dyson Vacuum Cleaner."</i></b>

        As a group, you've been invited to a very special event. With many VIPs present, it's expected for the <b>rules to be strict</b>.
        A Security Guard stands at the door wishing to conduct a bag check.

        You have a wide variety of random objects in hand, hoping to do... something with them all.
        What you don't have, however, is <b>knowledge of the rule in place</b>.

        One by one, you're allowed to test the validity of a <b>single object of any sort</b>.
        The Security Guard says the rules are classified information, but he is willing to <b>inform you when an object is valid</b>.

        The scoring of this game is simply based on <b>finding a valid object earliest</b>.
        <i>Only <b>1 Round</b> will be played.</i>

        <i><b>Practice mode is disabled for this minigame due to the full game being a single Round</b></i>.`
        },
        maxRounds: 1,
        enforceAllRounds: true,

        disablePractice: true,

        character: "security_guard",
        colourScheme: {cols: ["#8abdb4", "#7b91b6", "#bea377", "#b68b71"], dir: 40},
    },

    poker: {
        ref: "poker", category: "all_players", info: {name: "Poker (Texas Hold'em)", 
        quip: "Aim for the highest earnings in a session of 2-card Poker",
        description:
        `<i><b>"Looks like you weren't bluffing!"</i></b>

        Basic rules of Poker, with the only main difference being the use of a custom deck.
        <b>Please speak up now if you want a more detailed explanation</b>.

        <i>This game makes use of the ?DECK[Custom Playing Card Deck] rather than a normal 52 playing card set.
        You can view the full deck during gameplay if needed.</i>

        This game doesn't use your ?MONEY[Money]. Instead, you play <b>betting the points you will earn upon finishing the minigame</b>.
        Upon running out of points, you will be given <b>50 more points</b> and a strike that removes <b>100 points</b> at the end.
        In a single round, enough turns will be played for each player to be <b>small blind twice</b>.
        <i>Only <b>1 Round</b> will be played.</i>

        <i><b>Practice mode is disabled for this minigame due to the full game being a single Round</b></i>.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        requiresDiscord: true,
        customDeck: true,

        disablePractice: true,

        character: "jimbo",
        colourScheme: {cols: ["#469438", "#47b534", "#79ba6d", "#5a7f53"], dir: 60},
    },

    poker_five: {
        ref: "poker_five", category: "all_players", info: {name: "Poker (5-Card)", 
        quip: "Aim for the highest earnings in a session of 5-card Poker",
        description:
        `<i><b>"Three Headboards. Five Goas."</i></b>

        Similar rules to Texas Hold'em (2-card) Poker, with some key differences to gameplay:

        After initial blind bets, each player will be sent their own <b>5 Card Hand</b> to play with.
        A round of bets will be played, and then players will be sequentially prompted to <b>discard some cards</b>.
        Your cards will not be shown, but <b>everyone will know how many cards you've discarded</b>.
        Discarded cards will be replaced with newly drawn ones for a final 5 Card Hand.

        <i>This game makes use of the ?DECK[Custom Playing Card Deck] rather than a normal 52 playing card set.
        You can view the full deck during gameplay if needed.</i>

        This game doesn't use your ?MONEY[Money]. Instead, you play <b>betting the points you will earn upon finishing the minigame</b>.
        Upon running out of points, you will be given <b>50 more points</b> and a strike that removes <b>100 points</b> at the end.
        In a single round, enough turns will be played for each player to be <b>small blind twice</b>.
        <i>Only <b>1 Round</b> will be played.</i>

        <i><b>Practice mode is disabled for this minigame due to the full game being a single Round</b></i>.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        requiresDiscord: true,
        customDeck: true,

        disablePractice: true,

        character: "jimbo",
        colourScheme: {cols: ["#38945e", "#34b597", "#6dba90", "#74a383"], dir: 30},
    },

    russian_royale_loaded: {
        ref: "russian_royale_loaded", category: "all_players", info: {name: "Russian Royale - Loaded", 
        quip: "Russian Roulette, but everyone loads their own gun.",
        description:
        `<i><b>"It's high noon."</i></b>

        Everyone sits around a table, including the ?METAL[Bots]. In front of each character sits an auto-aiming, auto-firing <b>revolver</b>.

        At the start of the game, <i>the Creme Egg Discord Bot will ask you which chamber from 1 to 6 you want to put your bullet.</i>
        Just to be clear, <b>if everyone puts 1, the score rankings will be identical to the previous ?ALLP[Turn Cycle Minigame]</b>.

        Each revolver has <b>6 chambers</b>, and can fire 6 times.
        The chamber rotates a single time after each shot. It is guaranteed to shoot the bullet exactly once in 6 tries.

        Characters take it in turns to choose a revolver to fire at them.
        <b>You are allowed to choose a revolver that has already shot its bullet</b>, assuming it has not been fired 6 times yet.
        If you are shot, you are <b>removed from the game</b>. Your personal revolver can still be available to choose for other players.

        The scoring of this game is based on order of death. <b>The last character standing wins</b>.
        <i>Only <b>1 Round</b> will be played.</i>

        <i><b>Practice mode is disabled for this minigame due to the full game being a single Round</b></i>.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        requiresDiscord: true,
        allowBots: true,

        disablePractice: true,

        character: "white_death",
        colourScheme: {cols: ["#474040", "#3a2f32", "#302323", "#2f2424"], dir: 33},
    },

    russian_royale_rng: {
        ref: "russian_royale_rng", category: "all_players", info: {name: "Russian Royale - RNG", 
        quip: "Russian Roulette, but everyone has their own randomly loaded gun.",
        description:
        `<i><b>"It's high noon."</i></b>

        Everyone sits around a table, including the ?METAL[Bots]. In front of each character sits an auto-aiming, auto-firing <b>revolver</b>.

        A <b>single bullet is loaded into a uniformly random chamber of each weapon</b>.
        Each revolver has <b>6 chambers</b>, and can fire 6 times.
        The chamber rotates a single time after each shot. It is guaranteed to shoot the bullet exactly once in 6 tries.

        Characters take it in turns to choose a revolver to fire at them.
        <b>You are allowed to choose a revolver that has already shot its bullet</b>, assuming it has not been fired 6 times yet.
        If you are shot, you are <b>removed from the game</b>. Your personal revolver can still be available to choose for other players.

        The scoring of this game is based on order of death. <b>The last character standing wins</b>.
        <i>Only <b>1 Round</b> will be played.</i>

        <i><b>Practice mode is disabled for this minigame due to the full game being a single Round</b></i>.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        allowBots: true,

        disablePractice: true,

        character: "white_death",
        colourScheme: {cols: ["#2c2828", "#2f282a", "#383030", "#363636"], dir: 66},
    },

    strategy_steps: {
        ref: "strategy_steps", category: "all_players", info: {name: "Strategy Steps", 
        quip: "Reach the other side with movements of unique length only.",
        description:
        `<i><b>"I'm walkin' here!"</i></b>

        Players are lined up on a track of length 50 metres (longer if too many players). 
        The aim is to reach the end of the track first, with your final positioning affecting the score.

        Every turn, players can choose between moving <b>1, 3, or 5 metres forward</b> (more options if too many players).
        However, each movement will only be successful if <b>no one else chose that number</b>.
        For example, if a player says 1 and the other two say 5, only the player who said 1 will move.

        <i><b>Each turn</b>, you will be asked to direct message your <b>NEXT 3 MOVEMENTS</b> to the Creme Egg Discord Bot.</i>
        Message it a <b>3-digit number which only contains valid digits</b> (1, 3, and 5, plus any extra only if enabled).

        The scoring of this game is based on your <b>position the moment someone reaches the end</b>.
        <i>Only <b>1 Round</b> will be played.</i>

        <i><b>Practice mode is disabled for this minigame due to the full game being a single Round</b></i>.`
        },
        maxRounds: 1,
        enforceAllRounds: true,
        requiresDiscord: true,

        disablePractice: true,

        character: "dude_walking",
        colourScheme: {cols: ["#ff7878", "#ff9868", "#dcff41", "#ffeb6a"], dir: 22},
    },

    // vertiguessr (vertigo geoguessr)

} satisfies Record<string, Minigame>

export type MinigameRef = keyof typeof ALL_MINIGAMES

// Make trivia an entirely different dataset