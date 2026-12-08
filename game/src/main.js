// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, goal celebration, paused and full time.
//
// ?seed=N fixes the match. ?shot=title|play|goal|fulltime (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TEAM_HOME } from './config.js';
import { createRandom } from './random.js';
import {
  createMatch, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_GOALKICK,
  EVENT_KICK, EVENT_SAVE, PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY,
  PHASE_TITLE,
} from './state.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT,
  ACTION_SWITCH, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PAUSED, SCREEN_PLAY,
  SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (parsed && Number.isInteger(parsed.gf) && Number.isInteger(parsed.ga)) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let paused = false;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes and the goals.
  function announce(message) {
    status.textContent = message;
  }

  function screen() {
    if (match.state.phase === PHASE_TITLE) return SCREEN_TITLE;
    if (match.state.phase === PHASE_FULLTIME) return SCREEN_FULLTIME;
    if (match.state.phase === PHASE_GOAL) return SCREEN_GOAL;
    if (paused) return SCREEN_PAUSED;
    return SCREEN_PLAY;
  }

  function startMatch() {
    audio.unlock();
    match.startMatch();
    paused = false;
    audio.whistle(1);
    announce('Playing. Sunset Strikers against Harbour Blues. Ninety seconds on the clock.');
  }

  function finishMatch() {
    const state = match.state;
    const home = state.scoreHome;
    const away = state.scoreAway;
    if (!best || home > best.gf || (home === best.gf && away < best.ga)) {
      best = { gf: home, ga: away };
      saveBest(best);
    }
    audio.whistle(2);
    announce(`Full time. Sunset ${home}, Harbour ${away}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const current = screen();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && current === SCREEN_FULLTIME) {
      startMatch();
      return;
    }
    if (actions & ACTION_CONFIRM && current === SCREEN_TITLE) {
      audio.click();
      startMatch();
      return;
    }
    if (actions & ACTION_CONFIRM && current === SCREEN_FULLTIME) {
      startMatch();
      return;
    }
    if (actions & ACTION_PAUSE && (current === SCREEN_PLAY || current === SCREEN_GOAL)) {
      paused = true;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && current === SCREEN_PAUSED) {
      paused = false;
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    const state = match.state;
    if (state.phase === PHASE_TITLE || state.phase === PHASE_FULLTIME || paused) return;
    const dir = input.direction();
    const passPoint = input.takePassPoint();
    const events = match.step(STEP, {
      mx: dir.x,
      my: dir.y,
      sprint: input.sprinting(),
      shoot: Boolean(actions & ACTION_SHOOT),
      passTo: passPoint,
      switchPlayer: Boolean(actions & ACTION_SWITCH),
    });
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_GOAL_HOME) {
      audio.goalCheer();
      announce(`Goal for Sunset! ${state.scoreHome} – ${state.scoreAway}.`);
    }
    if (events & EVENT_GOAL_AWAY) {
      audio.goalCheer();
      announce(`Goal for Harbour. ${state.scoreHome} – ${state.scoreAway}.`);
    }
    if (events & EVENT_GOALKICK) audio.click();
    if (events & EVENT_FULLTIME) finishMatch();
  }

  /** Advance the match with the autopilot, for tests and the playtest driver. Returns a
   * small summary, so the driver can poll it over CDP without serialising the whole match. */
  function simulate(seconds) {
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i += 1) {
      if (match.state.phase === PHASE_FULLTIME) break;
      match.step(STEP, match.autopilotInput());
    }
    const state = match.state;
    return { phase: state.phase, clock: state.clock, scoreHome: state.scoreHome, scoreAway: state.scoreAway, goalCount: state.goalCount };
  }

  // The test hook: what the playtest driver reads. The match state itself is exposed so a
  // test can assert on the real rules; simulate() advances it with the autopilot.
  window.__game = {
    get screen() {
      return screen();
    },
    get phase() {
      return match.state.phase;
    },
    get clock() {
      return match.state.clock;
    },
    get scoreHome() {
      return match.state.scoreHome;
    },
    get scoreAway() {
      return match.state.scoreAway;
    },
    get goalCount() {
      return match.state.goalCount;
    },
    get ballOwnerTeam() {
      return match.state.ball.owner ? match.state.ball.owner.team : null;
    },
    get ballSpeed() {
      const ball = match.state.ball;
      return Math.hypot(ball.vx, ball.vy);
    },
    get controlledX() {
      return match.state.players[match.state.controlledIndex].x;
    },
    get controlledY() {
      return match.state.players[match.state.controlledIndex].y;
    },
    get controlledStamina() {
      return match.state.players[match.state.controlledIndex].stamina;
    },
    state: match.state,
    simulate,
  };

  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (match.state.phase === PHASE_TITLE || match.state.phase === PHASE_FULLTIME || paused) {
      accumulator = 0;
    } else {
      while (accumulator >= STEP && match.state.phase !== PHASE_TITLE && match.state.phase !== PHASE_FULLTIME && !paused) {
        step(actions);
        accumulator -= STEP;
      }
    }
    renderer.draw(match.state, screen(), best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen() === SCREEN_PLAY || screen() === SCREEN_GOAL)) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
