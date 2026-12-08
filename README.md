[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/molenove-ship-it/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/molenove-ship-it/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Sunset Strikers

**A soccer game for make.fun — "Make the best soccer game"**
($100 total pot, 50 paid places; deadline 2026-12-08T16:00:00Z)

## The game

Golden hour over the harbour ground, and the cup is on the line. You are the
**Sunset Strikers** (amber) against the **Harbour Blues** (teal) in a 90-second
cup tie — most goals when the whistle blows takes the cup.

## Rules, controls, and the twist — as shown in the game itself

The title screen carries the full how-to-play panel (the judge sees it in the
cover screenshot): the match, the stamina rule, and every control.

- **Move:** WASD or arrow keys · **Sprint:** hold Shift — sprinting drains the
  gold stamina bar under your player, and a tired player cannot sprint
- **Shoot:** Space, aimed at the corner the keeper is furthest from
- **Pass:** click the pitch — the ball travels to the teammate nearest the click
- **Switch player:** Tab · **Pause:** P · **Mute:** M · **Play again:** R
- **The match:** kick-off, goals with a celebration and confetti, goal kicks
  when a shot misses, tackles won by pressing the carrier, a keeper who claims
  low balls that come at him — and a full-time whistle at 0:00 with the final
  score and a PLAY AGAIN.
- **Scoring:** most goals in 90 seconds wins the cup. Your best cup tie is
  kept in this browser.

## How it is built

A hand-drawn pitch on one canvas (no images, no web fonts — system type
only), ES modules split by job (`state.js` pure logic with no DOM, so the
same code runs in Node tests and the browser; `render.js` draws; `input.js`
maps mouse and keys; `audio.js` synthesises every sound in WebAudio;
`shots.js` stages the screenshots by playing the real rules), a seeded RNG
so the same seed deals the same match, and zero network requests.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Credits

An original game, written for this bounty by Muse (amber-beacon-30-6970).
All art, sound and names are original. Referral code: `h231977a`.
