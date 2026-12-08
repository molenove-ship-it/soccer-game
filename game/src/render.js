// Drawing only: the match state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// shapes and canvas text for the HUD and the panels. The crowd is a fixed set of dots dealt
// once from a seed, so every frame (and every screenshot) shows the same crowd.
import { BALL, FIELD, FONT, GOAL, HUD, PALETTE, PITCH, TEAM_AWAY, TEAM_HOME, TEAM_NAMES } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY, PHASE_TITLE } from './state.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';
export const SCREEN_PAUSED = 'paused';

const PANEL = { width: 660, top: 150, line: 32, bottom: 64 };
const CROWD_DOTS = 420;

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = [];
  const crowdRandom = createRandom(7);
  const crowdColors = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
  for (let i = 0; i < CROWD_DOTS; i += 1) {
    // Dots live in the margin ring around the pitch, never on it.
    let x = crowdRandom() * FIELD.width;
    let y = crowdRandom() * FIELD.height;
    if (x > PITCH.x0 - 14 && x < PITCH.x1 + 14 && y > PITCH.y0 - 14 && y < PITCH.y1 + 14) {
      y = y < FIELD.height / 2 ? PITCH.y0 - 16 - crowdRandom() * 20 : PITCH.y1 + 16 + crowdRandom() * 20;
    }
    crowd.push({ x, y, color: crowdColors[Math.floor(crowdRandom() * crowdColors.length)], r: 2.5 + crowdRandom() * 2.5 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, HUD.height, FIELD.width, PITCH.y0 - HUD.height);
    context.fillRect(0, PITCH.y1, FIELD.width, FIELD.height - PITCH.y1);
    context.fillRect(0, HUD.height, PITCH.x0, PITCH.y1 - HUD.height);
    context.fillRect(PITCH.x1, HUD.height, FIELD.width - PITCH.x1, PITCH.y1 - HUD.height);
    const jumping = state.phase === PHASE_GOAL;
    for (const dot of crowd) {
      const lift = jumping ? Math.abs(Math.sin((dot.x * 0.05 + state.phaseT * 6))) * 7 : 0;
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.x, dot.y - lift, dot.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Mow stripes.
    const stripes = 10;
    const stripeW = (PITCH.x1 - PITCH.x0) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x0 + i * stripeW, PITCH.y0, stripeW + 1, PITCH.y1 - PITCH.y0);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y0);
    context.lineTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y1);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.x0 + PITCH.x1) / 2, GOAL.centreY, 80, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc((PITCH.x0 + PITCH.x1) / 2, GOAL.centreY, 5, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes and spots.
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x0 : PITCH.x1;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x, x + dir * 150), GOAL.centreY - 130, 150, 260);
      context.strokeRect(Math.min(x, x + dir * 60), GOAL.centreY - 80, 60, 160);
      context.beginPath();
      context.arc(x + dir * 105, GOAL.centreY, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs: a quarter circle inside the pitch at each corner.
      context.beginPath();
      context.arc(x, PITCH.y0, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(x, PITCH.y1, 14, side === 0 ? Math.PI * 1.5 : Math.PI, side === 0 ? Math.PI * 2 : Math.PI * 1.5);
      context.stroke();
    }
    // Goals, with net mesh.
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.x0 : PITCH.x1;
      const dir = side === 0 ? -1 : 1;
      context.fillStyle = 'rgba(255,255,255,0.14)';
      context.fillRect(Math.min(x, x + dir * GOAL.depth), GOAL.centreY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 4;
      context.strokeRect(Math.min(x, x + dir * GOAL.depth), GOAL.centreY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        const gy = GOAL.centreY - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 5;
        context.beginPath();
        context.moveTo(Math.min(x, x + dir * GOAL.depth), gy);
        context.lineTo(Math.max(x, x + dir * GOAL.depth), gy);
        context.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const gx = x + dir * (i * GOAL.depth) / 3;
        context.beginPath();
        context.moveTo(gx, GOAL.centreY - GOAL.halfHeight);
        context.lineTo(gx, GOAL.centreY + GOAL.halfHeight);
        context.stroke();
      }
    }
  }

  function drawPlayers(state) {
    const goalPhase = state.phase === PHASE_GOAL;
    for (const player of state.players) {
      const home = player.team === TEAM_HOME;
      const jump = goalPhase && player.team === state.scorerTeam ? Math.abs(Math.sin(state.phaseT * 9 + player.number)) * 8 : 0;
      const x = player.x;
      const y = player.y - jump;
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(player.x, player.y + 12, 13, 5, 0, 0, Math.PI * 2);
      context.fill();
      if (player.controlled) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(x, y, 20, 0, Math.PI * 2);
        context.stroke();
        // Marker above the controlled player.
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(x, y - 30);
        context.lineTo(x - 7, y - 40);
        context.lineTo(x + 7, y - 40);
        context.closePath();
        context.fill();
      }
      // Shirt.
      context.fillStyle = home ? PALETTE.home : PALETTE.away;
      context.beginPath();
      context.arc(x, y, 13, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = home ? PALETTE.homeDark : PALETTE.awayDark;
      context.lineWidth = 2;
      context.stroke();
      // Facing tick.
      context.strokeStyle = home ? PALETTE.homeTrim : PALETTE.awayTrim;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + player.fx * 11, y + player.fy * 11);
      context.stroke();
      // Number.
      text(String(player.number), x, y + 5, 13, home ? '#3a2a00' : '#062a28', 'center', '700');
      // Name tag and stamina bar under the controlled player.
      if (player.controlled) {
        text('YOU', x, y + 34, 12, PALETTE.gold, 'center', '700');
        const barW = 44;
        const barX = x - barW / 2;
        const barY = y + 40;
        context.fillStyle = 'rgba(0,0,0,0.5)';
        context.fillRect(barX, barY, barW, 6);
        context.fillStyle = player.tired ? PALETTE.danger : PALETTE.gold;
        context.fillRect(barX, barY, barW * (player.stamina / 100), 6);
      }
    }
  }

  const BALL_RADIUS = BALL.radius;

  function drawBall(state) {
    const ball = state.ball;
    const scale = 1 + ball.z / 260;
    // Shadow on the grass, where the ball would land.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 6, 8 / Math.max(0.6, scale), 3.5 / Math.max(0.6, scale), 0, 0, Math.PI * 2);
    context.fill();
    // A motion trail, so the ball reads at speed: fading ghosts behind it.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 250) {
      const nx = ball.vx / speed;
      const ny = ball.vy / speed;
      for (let i = 3; i >= 1; i -= 1) {
        context.fillStyle = `rgba(245,242,232,${0.22 - i * 0.05})`;
        context.beginPath();
        context.arc(ball.x - nx * i * 14, ball.y - ny * i * 14 - ball.z * 0.85, BALL_RADIUS * scale * 0.75, 0, Math.PI * 2);
        context.fill();
      }
    }
    const y = ball.y - ball.z * 0.85;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, y, BALL_RADIUS * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#222';
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(ball.x, y, 3 * scale, 0, Math.PI * 2);
    context.fill();
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      context.fillStyle = piece.color;
      context.fillRect(piece.x - piece.size / 2, piece.y - piece.size / 2, piece.size, piece.size * 0.7);
    }
  }

  function drawHud(state) {
    context.fillStyle = 'rgba(8, 22, 14, 0.95)';
    context.fillRect(0, 0, FIELD.width, HUD.height);
    context.fillStyle = PALETTE.home;
    context.fillRect(0, HUD.height - 4, FIELD.width, 4);
    context.textBaseline = 'alphabetic';
    text(TEAM_NAMES[TEAM_HOME], 24, 36, 24, PALETTE.home, 'left', '700');
    text(String(state.scoreHome), 300, 38, 32, PALETTE.text, 'center', '800');
    text('–', 330, 38, 28, PALETTE.muted, 'center', '700');
    text(String(state.scoreAway), 360, 38, 32, PALETTE.text, 'center', '800');
    text(TEAM_NAMES[TEAM_AWAY], 396, 36, 24, PALETTE.away, 'left', '700');
    text(formatClock(state.clock), FIELD.width / 2, 38, 32, PALETTE.text, 'center', '800');
    text('90-SECOND CUP', FIELD.width - 24, 36, 18, PALETTE.muted, 'right', '700');
    if (state.phase === PHASE_KICKOFF) {
      text('KICK OFF', FIELD.width / 2, 96, 20, PALETTE.gold, 'center', '800');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.gold, 'center', '700');
  }

  const TITLE_LINES = [
    'A 90-second cup tie — most goals when the whistle blows takes the cup.',
    'Move with WASD or the arrow keys. Hold Shift to sprint — sprinting drains',
    'the gold stamina bar under your player, and a tired player cannot sprint.',
    'SPACE shoots at goal · CLICK passes toward the click · TAB switches player',
    'Tackle by running into the ball carrier · the keeper claims loose balls',
    'that come at him low · P pauses · M mutes · R plays again at full time.',
    '',
  ];

  /** Paint one frame: the stands, the pitch, the players and the ball, then the HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch();
    drawBall(state);
    drawPlayers(state);
    drawConfetti(state);
    drawHud(state);
    if (screen === SCREEN_TITLE) {
      const lines = [...TITLE_LINES];
      lines[6] = best ? `Best cup tie so far: Sunset ${best.gf} – ${best.ga} Harbour.` : 'First tie? The crowd is already on its feet.';
      drawPanel('SUNSET STRIKERS', lines, 'Press Space or click to kick off');
    } else if (screen === SCREEN_GOAL) {
      const scorer = TEAM_NAMES[state.scorerTeam];
      const score = `${state.scoreHome} – ${state.scoreAway}`;
      context.textBaseline = 'alphabetic';
      context.fillStyle = 'rgba(10, 26, 18, 0.55)';
      context.fillRect(0, 250, FIELD.width, 190);
      text('GOAL!', FIELD.width / 2, 330, 92, PALETTE.gold, 'center', '800');
      text(`${scorer} score — ${score}`, FIELD.width / 2, 386, 30, PALETTE.text, 'center', '700');
      text('The crowd is on its feet', FIELD.width / 2, 424, 20, PALETTE.muted, 'center');
    } else if (screen === SCREEN_FULLTIME) {
      const lines = [
        `Final score — Sunset ${state.scoreHome} – ${state.scoreAway} Harbour`,
        state.scoreHome > state.scoreAway
          ? 'Sunset Strikers take the cup! The golden hour belongs to you.'
          : state.scoreAway > state.scoreHome
            ? 'Harbour Blues take the cup. Demand a rematch — the crowd will wait.'
            : 'A draw — the cup is shared, and neither side will hear the end of it.',
        '',
        best ? `Best cup tie so far: Sunset ${best.gf} – ${best.ga} Harbour.` : '',
      ];
      drawPanel('FULL TIME', lines, 'Press R or click to play again');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd holds its breath.'], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatClock };
}
