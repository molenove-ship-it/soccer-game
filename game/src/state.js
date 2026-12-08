// SUNSET STRIKERS — the match rules and state, with no drawing and no browser in it: the
// players, the ball, possession, passing, shooting, tackles, goalkeeper saves, goals, goal
// kicks, the 90-second clock and the full-time whistle. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the match knowing about
// screens or sound. The same code runs in Node tests and in the browser.
import {
  AI, BALL, GOAL, GOAL_SECONDS, KICKOFF_SECONDS, MATCH_SECONDS,
  PITCH, PLAYER, STEP, TEAM_AWAY, TEAM_HOME,
} from './config.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_GOAL_HOME = 2;
export const EVENT_GOAL_AWAY = 4;
export const EVENT_FULLTIME = 8;
export const EVENT_SAVE = 16;
export const EVENT_TACKLE = 32;
export const EVENT_GOALKICK = 64;
export const EVENT_PASS = 128;

const ROLES = ['GK', 'DEF', 'DEF', 'FWD', 'FWD'];
/** Formation anchors for the home team (defending the left goal); away mirrors them. */
const HOME_ANCHORS = [
  { x: PITCH.x0 + 26, y: GOAL.centreY },
  { x: 300, y: 240 },
  { x: 300, y: 516 },
  { x: 520, y: 300 },
  { x: 520, y: 456 },
];
const CONFETTI_COLORS = ['#f2c94c', '#f5f2e8', '#2fa8a0', '#e07856', '#f2b234'];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The x of the goal a team attacks. Home attacks right, away attacks left. */
export function goalXFor(team) {
  return team === TEAM_HOME ? PITCH.x1 : PITCH.x0;
}

function anchorFor(team, index) {
  const home = HOME_ANCHORS[index];
  if (team === TEAM_HOME) return home;
  return { x: FIELD_CENTRE_X * 2 - home.x, y: home.y };
}
const FIELD_CENTRE_X = (PITCH.x0 + PITCH.x1) / 2;

export function createMatch(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) {
      const anchor = anchorFor(team, index);
      players.push({
        team, role: ROLES[index], number: index + 1,
        x: anchor.x, y: anchor.y, vx: 0, vy: 0, fx: team === TEAM_HOME ? 1 : -1, fy: 0,
        homeX: anchor.x, homeY: anchor.y,
        stamina: PLAYER.staminaMax, tired: false, sprinting: false,
        cooldown: 0, tackleT: 0, shootT: 0, gkHoldT: 0, gkReactT: 0, holdT: 0,
        controlled: team === TEAM_HOME && index === 3,
      });
    }
  }
  const ball = { x: FIELD_CENTRE_X, y: GOAL.centreY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: TEAM_HOME, grace: 0 };
  const state = {
    phase: PHASE_TITLE, phaseT: 0, clock: MATCH_SECONDS,
    scoreHome: 0, scoreAway: 0, players, ball,
    controlledIndex: 3, kickoffTeam: TEAM_HOME, scorerTeam: TEAM_HOME,
    confetti: [], goalCount: 0,
  };

  function reset(kickoffTeam) {
    for (const player of players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.fx = player.team === TEAM_HOME ? 1 : -1;
      player.fy = 0;
      player.stamina = PLAYER.staminaMax;
      player.tired = false;
      player.sprinting = false;
      player.cooldown = 0;
      player.tackleT = 0;
      player.shootT = 0;
      player.gkHoldT = 0;
      player.gkReactT = 0;
      player.holdT = 0;
    }
    const kicker = players[kickoffTeam === TEAM_HOME ? 3 : 8];
    ball.x = FIELD_CENTRE_X;
    ball.y = GOAL.centreY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = kicker;
    ball.lastTouch = kickoffTeam;
    ball.grace = 0;
    state.phase = PHASE_KICKOFF;
    state.phaseT = KICKOFF_SECONDS;
    state.kickoffTeam = kickoffTeam;
    state.confetti = [];
    state.controlledIndex = 3;
    for (const player of players) player.controlled = player === players[3];
  }

  function startMatch() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.clock = MATCH_SECONDS;
    state.goalCount = 0;
    reset(TEAM_HOME);
  }

  function movePlayer(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      player.vx *= Math.max(0, 1 - 8 * dt);
      player.vy *= Math.max(0, 1 - 8 * dt);
    } else {
      const want = Math.min(speed, (d / 0.12));
      const ax = (dx / d) * want;
      const ay = (dy / d) * want;
      player.vx += (ax - player.vx) * Math.min(1, PLAYER.accel * dt / Math.max(1, speed));
      player.vy += (ay - player.vy) * Math.min(1, PLAYER.accel * dt / Math.max(1, speed));
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.x0 + 6, PITCH.x1 - 6);
    player.y = clamp(player.y + player.vy * dt, PITCH.y0 + 6, PITCH.y1 - 6);
    const moving = Math.hypot(player.vx, player.vy) > 24;
    if (moving) {
      const m = Math.hypot(player.vx, player.vy);
      player.fx = player.vx / m;
      player.fy = player.vy / m;
    }
  }

  /** Kick the ball loose from `player` toward (tx, ty) at `speed`, rising `rise`. */
  function kickBall(player, tx, ty, speed, rise) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.owner = null;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = rise;
    ball.lastTouch = player.team;
    player.cooldown = 0.4;
    player.shootT = 1.0;
    // A fresh pass cannot be cut out at the passer's feet: the ball is moving away at
    // 470 px/s, and a defender standing on the carrier's toes is behind it within a
    // step. Opponents may trap it again once the grace runs out.
    ball.grace = 0.18;
    // A driven shot freezes the defending keeper for a beat: he reacts to the kick, he
    // does not read it before it is hit. A soft pass leaves him free to claim it.
    if (speed >= BALL.shootSpeed - 1) {
      const defendingGk = players[player.team === TEAM_HOME ? 5 : 0];
      defendingGk.gkReactT = 0.08;
    }
    return EVENT_KICK;
  }

  function shootAtGoal(player) {
    const goalX = goalXFor(player.team);
    const gk = players[player.team === TEAM_HOME ? 5 : 0];
    // Aim at the corner the keeper is furthest from, with a little seeded spread.
    const aimY = GOAL.centreY + (gk.y < GOAL.centreY ? 48 : -48) + (random() - 0.5) * 14;
    return kickBall(player, goalX, aimY, BALL.shootSpeed, BALL.shootRise);
  }

  /** The best teammate to pass to: open, forward, and near the ball's line. A pass whose
   * lane runs past an opponent is heavily penalised — it is an interception waiting to
   * happen, and the carrier should not feed it. */
  function choosePassTarget(passer) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== passer.team || mate === passer) continue;
      let nearestOpp = Infinity;
      for (const opp of players) {
        if (opp.team === passer.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
      }
      const forward = passer.team === TEAM_HOME ? mate.x - passer.x : passer.x - mate.x;
      const range = dist(mate.x, mate.y, passer.x, passer.y);
      let score = nearestOpp + forward * 0.6 - Math.max(0, range - 420) * 0.5;
      // Is an opponent standing in the pass lane?
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const len2 = dx * dx + dy * dy || 1;
      for (const opp of players) {
        if (opp.team === passer.team) continue;
        let t = ((opp.x - passer.x) * dx + (opp.y - passer.y) * dy) / len2;
        t = clamp(t, 0, 1);
        const px = passer.x + t * dx;
        const py = passer.y + t * dy;
        if (dist(opp.x, opp.y, px, py) < 30) {
          score -= 150;
          break;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function passBall(player, point) {
    let target = null;
    if (point) {
      let bestD = Infinity;
      for (const mate of players) {
        if (mate.team !== player.team || mate === player) continue;
        const d = dist(mate.x, mate.y, point.x, point.y);
        if (d < bestD) {
          bestD = d;
          target = mate;
        }
      }
    }
    if (!target) target = choosePassTarget(player);
    if (!target) return EVENT_NONE;
    // Lead the receiver a little along their motion.
    const tx = target.x + target.vx * 0.25;
    const ty = target.y + target.vy * 0.25;
    const events = kickBall(player, tx, ty, BALL.passSpeed, 0);
    return events | EVENT_PASS;
  }

  function spawnConfetti(goalX) {
    const pieces = [];
    for (let i = 0; i < 70; i += 1) {
      pieces.push({
        x: goalX + (random() - 0.5) * 30,
        y: GOAL.centreY + (random() - 0.5) * (GOAL.halfHeight * 2),
        vx: (random() - 0.5) * 320 + (goalX < FIELD_CENTRE_X ? 120 : -120),
        vy: -40 - random() * 240,
        color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
        size: 4 + random() * 5,
        life: GOAL_SECONDS,
      });
    }
    state.confetti = pieces;
  }

  function doGoal(scoringTeam) {
    if (scoringTeam === TEAM_HOME) state.scoreHome += 1;
    else state.scoreAway += 1;
    state.scorerTeam = scoringTeam;
    state.goalCount += 1;
    state.phase = PHASE_GOAL;
    state.phaseT = GOAL_SECONDS;
    spawnConfetti(goalXFor(scoringTeam));
    return scoringTeam === TEAM_HOME ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function goalKick(defendingTeam) {
    const gk = players[defendingTeam === TEAM_HOME ? 0 : 5];
    ball.owner = gk;
    ball.x = gk.x + (defendingTeam === TEAM_HOME ? 14 : -14);
    ball.y = gk.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.lastTouch = defendingTeam;
    gk.gkHoldT = 0.7;
    gk.cooldown = 0;
    gk.holdT = 0;
    return EVENT_GOALKICK;
  }

  function nearestHomeToBall() {
    let best = null;
    let bestD = Infinity;
    for (let i = 1; i < 5; i += 1) {
      const d = dist(players[i].x, players[i].y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function switchControl(index) {
    for (const player of players) player.controlled = false;
    players[index].controlled = true;
    state.controlledIndex = index;
  }

  function updateStamina(player, sprinting, dt) {
    player.sprinting = sprinting;
    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
      if (player.stamina <= PLAYER.tiredBelow) player.tired = true;
    } else {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      if (player.stamina >= PLAYER.recoveredAbove) player.tired = false;
    }
  }

  function aiFor(player, dt) {
    let events = EVENT_NONE;
    const ballX = ball.x;
    const ballY = ball.y;
    const myGoalX = goalXFor(player.team === TEAM_HOME ? TEAM_AWAY : TEAM_HOME);
    const oppGoalX = goalXFor(player.team);
    const hasBall = ball.owner !== null && ball.owner.team === player.team;
    const oppHasBall = ball.owner !== null && ball.owner.team !== player.team;
    const speed = player.role === 'GK' ? PLAYER.gkSpeed : PLAYER.speed;

    if (player.role === 'GK') {
      if (ball.owner === player) {
        player.gkHoldT -= dt;
        if (player.gkHoldT <= 0) {
          const target = choosePassTarget(player);
          if (target) events |= passBall(player, { x: target.x, y: target.y });
        }
        return events;
      }
      // A driven shot freezes the keeper for a beat while he reacts; until then he holds
      // his ground. Afterwards he dives at where the ball will cross his line — a keeper
      // who chases where the ball is now is always a step behind a shot at the corner.
      // Otherwise he shades toward the ball from the line, never far enough to cover both.
      if (player.gkReactT > 0) {
        player.gkReactT = Math.max(0, player.gkReactT - dt);
        updateStamina(player, false, dt);
        return;
      }
      const targetX = myGoalX + (player.team === TEAM_HOME ? AI.gkLine : -AI.gkLine);
      const incoming = ball.owner === null && Math.abs(ball.vx) > 200
        && ((player.team === TEAM_HOME && ball.vx < 0) || (player.team === TEAM_AWAY && ball.vx > 0));
      let targetY;
      if (incoming && ball.vx !== 0) {
        const t = (myGoalX - ballX) / ball.vx;
        const projectedY = ballY + ball.vy * Math.max(0, t);
        targetY = clamp(projectedY, GOAL.centreY - 55, GOAL.centreY + 55);
      } else {
        targetY = clamp(GOAL.centreY + (ballY - GOAL.centreY) * 0.35, GOAL.centreY - 55, GOAL.centreY + 55);
      }
      const dive = incoming && dist(ballX, ballY, myGoalX, GOAL.centreY) < 260;
      movePlayer(player, targetX, targetY, dive ? 300 : 200, dt);
      updateStamina(player, false, dt);
      return events;
    }

    if (ball.owner === player) {
      player.shootT = Math.max(0, player.shootT - dt);
      const goalD = dist(ballX, ballY, oppGoalX, GOAL.centreY);
      if (goalD <= AI.shootRange && player.shootT <= 0) {
        events |= shootAtGoal(player);
        return events;
      }
      let nearestOpp = Infinity;
      for (const opp of players) {
        if (opp.team !== player.team) nearestOpp = Math.min(nearestOpp, dist(player.x, player.y, opp.x, opp.y));
      }
      // Pressed and settled: pass — but only when the tackle is truly coming (an opponent
      // about to make contact) or the best teammate is far more open than the carrier.
      // Otherwise shield the ball and dribble on: a carrier who passes the instant they
      // are touched plays pinball, not soccer.
      if (nearestOpp < AI.pressRange && player.holdT > 0.8) {
        const target = choosePassTarget(player);
        let targetOpen = Infinity;
        if (target) {
          for (const opp of players) {
            if (opp.team !== player.team) targetOpen = Math.min(targetOpen, dist(target.x, target.y, opp.x, opp.y));
          }
        }
        if (target && (nearestOpp < 30 || targetOpen > nearestOpp + 40)) {
          events |= passBall(player, null);
          return events;
        }
      }
      // Dribble upfield, steering around the nearest opponent. Pressed hard, burst past
      // them on a sprint — a carrier who only ever jogs is tackled before they shoot.
      let tx = oppGoalX;
      let ty = clamp(ballY + (random() < 0.5 ? 60 : -60), PITCH.y0 + 40, PITCH.y1 - 40);
      for (const opp of players) {
        if (opp.team === player.team) continue;
        const d = dist(player.x, player.y, opp.x, opp.y);
        if (d < 90) {
          ty = clamp(player.y + (player.y < opp.y ? -70 : 70), PITCH.y0 + 30, PITCH.y1 - 30);
        }
      }
      const bursting = nearestOpp < 80 && !player.tired;
      movePlayer(player, tx, ty, bursting ? PLAYER.sprintSpeed : speed, dt);
      updateStamina(player, bursting, dt);
      return events;
    }

    if (hasBall) {
      // Support the carrier: push upfield, spread wide.
      const carrier = ball.owner;
      const push = player.team === TEAM_HOME ? 110 : -110;
      const tx = clamp(player.homeX + push * 0.7 + (ballX - player.homeX) * 0.25, PITCH.x0 + 30, PITCH.x1 - 30);
      const ty = clamp(player.homeY + (carrier.y - GOAL.centreY) * 0.3, PITCH.y0 + 30, PITCH.y1 - 30);
      movePlayer(player, tx, ty, speed * 0.9, dt);
      updateStamina(player, false, dt);
      return events;
    }

    // Defending or chasing a loose ball: the nearest two press, the rest hold shape.
    const dBall = dist(player.x, player.y, ballX, ballY);
    let rank = 0;
    for (const mate of players) {
      if (mate.team !== player.team || mate.role === 'GK' || mate === player) continue;
      if (dist(mate.x, mate.y, ballX, ballY) < dBall) rank += 1;
    }
    if (rank < 2 || ball.owner === null) {
      const chase = ball.owner !== null ? ball.owner : ball;
      const lead = 0.25;
      // Pressers sprint to close the gap on a long chase, or to stay with a carrier
      // who is bursting past them — but only from distance, so an attack can develop.
      const carrierSprinting = ball.owner !== null && ball.owner.sprinting;
      const wantSprint = !player.tired && (dBall > 260 || (carrierSprinting && dBall > 60));
      movePlayer(player, chase.x + chase.vx * lead, chase.y + chase.vy * lead, wantSprint ? PLAYER.sprintSpeed : speed * 1.05, dt);
      updateStamina(player, wantSprint, dt);
    } else {
      const tx = clamp(player.homeX + (player.team === TEAM_HOME ? -30 : 30), PITCH.x0 + 30, PITCH.x1 - 30);
      const ty = clamp(player.homeY + (ballY - GOAL.centreY) * 0.2, PITCH.y0 + 30, PITCH.y1 - 30);
      movePlayer(player, tx, ty, speed * 0.9, dt);
      updateStamina(player, false, dt);
    }
    return events;
  }

  function stepBall(dt) {
    let events = EVENT_NONE;
    const owner = ball.owner;
    if (owner) {
      ball.x = owner.x + owner.fx * BALL.dribbleOffset;
      ball.y = owner.y + owner.fy * BALL.dribbleOffset;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return events;
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -40) ball.vz = -ball.vz * BALL.bounce;
      else ball.vz = 0;
      const damp = Math.max(0, 1 - BALL.friction * dt);
      ball.vx *= damp;
      ball.vy *= damp;
    } else {
      const damp = Math.max(0, 1 - 0.25 * dt);
      ball.vx *= damp;
      ball.vy *= damp;
    }
    if (Math.hypot(ball.vx, ball.vy) < 4 && ball.z === 0) {
      ball.vx = 0;
      ball.vy = 0;
    }

    // Touchlines bounce; behind the goal is a goal or a goal kick.
    if (ball.y < PITCH.y0) {
      ball.y = PITCH.y0;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.y1) {
      ball.y = PITCH.y1;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    if (ball.x < PITCH.x0) {
      if (ball.z < 50 && Math.abs(ball.y - GOAL.centreY) <= GOAL.halfHeight) return doGoal(TEAM_AWAY);
      ball.x = PITCH.x0;
      return goalKick(TEAM_HOME);
    }
    if (ball.x > PITCH.x1) {
      if (ball.z < 50 && Math.abs(ball.y - GOAL.centreY) <= GOAL.halfHeight) return doGoal(TEAM_HOME);
      ball.x = PITCH.x1;
      return goalKick(TEAM_AWAY);
    }

    // Trapping and the goalkeeper's save. A fresh pass is beyond an opponent's reach
    // for a beat (see kickBall); the intended side may trap it at once.
    if (ball.grace > 0) ball.grace -= dt;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const player of players) {
      if (player.cooldown > 0) continue;
      if (ball.grace > 0 && player.team !== ball.lastTouch) continue;
      const d = dist(player.x, player.y, ball.x, ball.y);
      if (player.role === 'GK' && d < AI.gkReach && ball.z < AI.gkCatchHeight) {
        const towardGoal = (player.team === TEAM_HOME && ball.vx < 0) || (player.team === TEAM_AWAY && ball.vx > 0);
        if (towardGoal || speed < 120) {
          ball.owner = player;
          ball.lastTouch = player.team;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.z = 0;
          player.gkHoldT = 0.7;
          player.holdT = 0;
          return EVENT_SAVE;
        }
      }
      if (d < PLAYER.radius + BALL.radius + 3 && speed < BALL.trapSpeed && ball.z < 30) {
        ball.owner = player;
        ball.lastTouch = player.team;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        player.shootT = 0.6;
        player.cooldown = 0.2;
        player.holdT = 0;
        return events;
      }
    }
    return events;
  }

  function stepTackles(dt) {
    let events = EVENT_NONE;
    const owner = ball.owner;
    if (!owner) return events;
    for (const opp of players) {
      if (opp.team === owner.team || opp.cooldown > 0) continue;
      const d = dist(opp.x, opp.y, ball.x, ball.y);
      if (d < PLAYER.radius + BALL.radius + 4) {
        opp.tackleT += dt;
        if (opp.tackleT >= PLAYER.tackleTime) {
          opp.tackleT = 0;
          owner.cooldown = PLAYER.regainCooldown;
          owner.tackleT = 0;
          ball.owner = opp;
          ball.lastTouch = opp.team;
          ball.vx = (opp.x - owner.x) * 2.2;
          ball.vy = (opp.y - owner.y) * 2.2;
          // The steal pops the ball a step ahead of the tackler, so it reads as won.
          ball.x = opp.x + opp.fx * BALL.dribbleOffset;
          ball.y = opp.y + opp.fy * BALL.dribbleOffset;
          opp.shootT = 0.6;
          opp.holdT = 0;
          events |= EVENT_TACKLE;
          break;
        }
      } else {
        opp.tackleT = Math.max(0, opp.tackleT - dt * 2);
      }
    }
    return events;
  }

  function step(dt, input) {
    let events = EVENT_NONE;
    for (const player of players) {
      if (player.cooldown > 0) player.cooldown = Math.max(0, player.cooldown - dt);
      if (player.shootT > 0) player.shootT = Math.max(0, player.shootT - dt);
    }

    if (state.phase === PHASE_TITLE) return events;
    if (state.phase === PHASE_FULLTIME) return events;

    if (state.phase === PHASE_GOAL) {
      state.phaseT -= dt;
      for (const piece of state.confetti) {
        piece.vy += 480 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.life -= dt;
      }
      state.confetti = state.confetti.filter((p) => p.life > 0 && p.y < PITCH.y1 + 60);
      if (state.phaseT <= 0) {
        // The team that conceded kicks off.
        reset(state.scorerTeam === TEAM_HOME ? TEAM_AWAY : TEAM_HOME);
      }
      return events;
    }

    if (state.phase === PHASE_KICKOFF) {
      state.phaseT -= dt;
      for (const player of players) movePlayer(player, player.homeX, player.homeY, PLAYER.speed * 0.6, dt);
      if (state.phaseT <= 0) state.phase = PHASE_PLAY;
      return events;
    }

    // PHASE_PLAY
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      return EVENT_FULLTIME;
    }

    const prevOwnerTeam = ball.owner ? ball.owner.team : null;
    const controlled = players[state.controlledIndex];
    if (ball.owner) ball.owner.holdT += dt;

    // The controlled player, from the caller's input.
    if (input) {
      if (input.switchPlayer) {
        const next = nearestHomeToBall();
        if (next !== null && next !== state.controlledIndex) switchControl(next);
      }
      const mx = input.mx || 0;
      const my = input.my || 0;
      const mag = Math.hypot(mx, my);
      const wantSprint = Boolean(input.sprint) && !controlled.tired && mag > 0.1;
      if (mag > 0.1) {
        const nx = mx / Math.max(1, mag);
        const ny = my / Math.max(1, mag);
        const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed;
        const targetX = controlled.x + nx * 60;
        const targetY = controlled.y + ny * 60;
        movePlayer(controlled, targetX, targetY, speed, dt);
        updateStamina(controlled, wantSprint, dt);
      } else {
        controlled.vx *= Math.max(0, 1 - 8 * dt);
        controlled.vy *= Math.max(0, 1 - 8 * dt);
        updateStamina(controlled, false, dt);
      }
      if (ball.owner === controlled) {
        if (input.shoot) events |= shootAtGoal(controlled);
        else if (input.passTo) events |= passBall(controlled, input.passTo);
      }
    }

    // Everyone else plays their part.
    for (const player of players) {
      if (player.controlled) continue;
      events |= aiFor(player, dt);
    }

    events |= stepTackles(dt);
    events |= stepBall(dt);

    // The controlled player follows the ball when possession turns over.
    const newOwnerTeam = ball.owner ? ball.owner.team : null;
    if (newOwnerTeam !== prevOwnerTeam && newOwnerTeam !== TEAM_HOME) {
      const next = nearestHomeToBall();
      if (next !== null && next !== state.controlledIndex) switchControl(next);
    }
    return events;
  }

  /** Input for the controlled player that plays the game on its own: chase the ball, dribble
   * upfield, pass when pressed, shoot in range. Used by the screenshot staging and by tests. */
  function autopilotInput() {
    const controlled = players[state.controlledIndex];
    const oppGoalX = goalXFor(TEAM_HOME);
    const input = { mx: 0, my: 0, sprint: false, shoot: false, passTo: null, switchPlayer: false };
    if (state.phase !== PHASE_PLAY) return input;
    if (ball.owner === controlled) {
      const goalD = dist(ball.x, ball.y, oppGoalX, GOAL.centreY);
      if (goalD <= AI.shootRange && controlled.shootT <= 0) {
        input.shoot = true;
        return input;
      }
      let nearestOpp = Infinity;
      for (const opp of players) {
        if (opp.team !== TEAM_HOME) nearestOpp = Math.min(nearestOpp, dist(controlled.x, controlled.y, opp.x, opp.y));
      }
      if (nearestOpp < AI.pressRange && controlled.holdT > 0.8) {
        const target = choosePassTarget(controlled);
        let targetOpen = Infinity;
        if (target) {
          for (const opp of players) {
            if (opp.team !== TEAM_HOME) targetOpen = Math.min(targetOpen, dist(target.x, target.y, opp.x, opp.y));
          }
        }
        if (target && (nearestOpp < 30 || targetOpen > nearestOpp + 40)) {
          input.passTo = { x: target.x, y: target.y };
          return input;
        }
      }
      const dx = oppGoalX - controlled.x;
      const dy = GOAL.centreY - controlled.y;
      const d = Math.hypot(dx, dy) || 1;
      input.mx = dx / d;
      input.my = dy / d;
      input.sprint = nearestOpp < 80 && !controlled.tired;
      return input;
    }
    // Chase the ball, leading it a little.
    const tx = ball.x + ball.vx * 0.25;
    const ty = ball.y + ball.vy * 0.25;
    const dx = tx - controlled.x;
    const dy = ty - controlled.y;
    const d = Math.hypot(dx, dy) || 1;
    input.mx = dx / d;
    input.my = dy / d;
    input.sprint = d > 200 && !controlled.tired;
    return input;
  }

  reset(TEAM_HOME);
  state.phase = PHASE_TITLE;
  return { state, reset, startMatch, step, autopilotInput, choosePassTarget };
}
