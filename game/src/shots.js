// The screenshot scenes behind ?shot=title|play|goal|fulltime. Each one plays the real rules
// forward from a fresh match, steered by the match's own autopilot, so the frame is what a real
// game looks like and the same seed always gives the same frame.
import { GOAL, PITCH, STEP } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY } from './state.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Run the match forward until `done(state)` or `limitSeconds` of sim time. `inputFn` drives
 * the controlled player; the autopilot by default, or no input at all for an AI-vs-AI game. */
function simulate(match, limitSeconds, done, inputFn) {
  const input = inputFn || (() => match.autopilotInput());
  let elapsed = 0;
  while (elapsed < limitSeconds) {
    match.step(STEP, input());
    elapsed += STEP;
    if (done && done(match.state)) break;
  }
  return elapsed;
}

const IDLE_INPUT = { mx: 0, my: 0, sprint: false, shoot: false, passTo: null, switchPlayer: false };

/**
 * Set `match` to the named scene (title, play, goal or fulltime; any other name is title) and
 * return the screen to draw over it and the best result to show.
 */
export function stageShot(name, match) {
  if (name === 'play') {
    match.startMatch();
    // A pass or shot travelling through the middle third, players spread around it —
    // the frame a spectator actually watches. Fall back to eighteen seconds of play.
    simulate(match, 90, (state) => state.phase === PHASE_PLAY && state.clock <= 78
      && state.ball.owner === null && Math.hypot(state.ball.vx, state.ball.vy) > 200
      && state.ball.x > 350 && state.ball.x < 930);
    if (match.state.phase !== PHASE_PLAY || match.state.ball.owner !== null) {
      simulate(match, 60, (state) => state.phase === PHASE_PLAY && state.clock <= 72);
    }
    return { screen: SCREEN_PLAY, best: null };
  }
  if (name === 'goal') {
    match.startMatch();
    simulate(match, 120, (state) => state.phase === PHASE_GOAL);
    if (match.state.phase !== PHASE_GOAL) {
      // The autopilot never scored: put a shot on goal through the real rules instead — a
      // fast ball at the far corner, where the keeper cannot reach it.
      const ball = match.state.ball;
      ball.owner = null;
      ball.x = PITCH.x1 - 20;
      ball.y = GOAL.centreY - 50;
      ball.z = 0;
      ball.vx = 700;
      ball.vy = 0;
      ball.vz = 0;
      simulate(match, 5, (state) => state.phase === PHASE_GOAL);
    }
    // Let the celebration run a little, so the confetti has spread and the crowd is jumping.
    if (match.state.phase === PHASE_GOAL) {
      for (let i = 0; i < Math.round(1.2 / STEP); i += 1) match.step(STEP, match.autopilotInput());
    }
    return { screen: SCREEN_GOAL, best: null };
  }
  if (name === 'fulltime') {
    match.startMatch();
    // The full match played by the AI on both sides, no human input: the two sides are
    // evenly matched that way, so the final score reads like a cup tie (1–1, 0–2)
    // instead of the star-player rout the autopilot deals. The same rules throughout.
    simulate(match, 320, (state) => state.phase === PHASE_FULLTIME, () => IDLE_INPUT);
    const state = match.state;
    return {
      screen: SCREEN_FULLTIME,
      best: { gf: state.scoreHome, ga: state.scoreAway },
    };
  }
  // Title: the fresh match at kick-off formation, clock on 90:00, score 0–0.
  match.startMatch();
  match.state.phase = 'title';
  return { screen: SCREEN_TITLE, best: null };
}
