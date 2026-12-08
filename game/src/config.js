// SUNSET STRIKERS — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. A 90-second cup tie: Sunset Strikers (amber, attack right) vs Harbour Blues
// (teal, attack left). First to the most goals when the clock runs out takes the cup.

export const FIELD = { width: 1280, height: 720 };
export const HUD = { height: 56 };
export const PITCH = { x0: 64, y0: 88, x1: 1216, y1: 668 };
export const GOAL = { halfHeight: 60, depth: 26, centreY: 378 };
export const MATCH_SECONDS = 90;
export const KICKOFF_SECONDS = 1.2;
export const GOAL_SECONDS = 2.6;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const TEAM_HOME = 0;
export const TEAM_AWAY = 1;
export const TEAM_NAMES = ['SUNSET STRIKERS', 'HARBOUR BLUES'];
export const TEAM_SHORT = ['SUNSET', 'HARBOUR'];

export const PLAYER = {
  radius: 13,
  speed: 235,
  sprintSpeed: 330,
  gkSpeed: 265,
  accel: 2600,
  staminaMax: 100,
  sprintDrain: 28,
  staminaRegen: 14,
  tiredBelow: 15,
  recoveredAbove: 32,
  /** Seconds of contact with the ball carrier before a tackle comes off. */
  tackleTime: 0.4,
  /** Seconds after losing the ball before a player may take it again. */
  regainCooldown: 0.5,
};

export const BALL = {
  radius: 9,
  /** Rolling friction: velocity falls by this fraction per second. */
  friction: 1.9,
  passSpeed: 470,
  shootSpeed: 640,
  shootRise: 230,
  gravity: 900,
  bounce: 0.45,
  /** A loose ball slower than this may be trapped by a player. */
  trapSpeed: 540,
  dribbleOffset: 19,
};

export const AI = {
  /** Shoot when this close to the opposing goal. */
  shootRange: 240,
  /** Pass when a pressing opponent is this close. */
  pressRange: 46,
  /** How far a goalkeeper strays from the line, in px. */
  gkLine: 26,
  /** Goalkeeper catches a ball that is this close and low. */
  gkReach: 30,
  gkCatchHeight: 70,
};

export const PALETTE = {
  backdrop: '#0d1f16',
  grassA: '#2e7d46',
  grassB: '#2a7340',
  line: 'rgba(255,255,255,0.85)',
  stand: '#17301f',
  crowdA: '#f2c94c',
  crowdB: '#e8e4d8',
  crowdC: '#7fb3d5',
  crowdD: '#e07856',
  home: '#f2b234',
  homeDark: '#c78d1a',
  homeTrim: '#fff3d6',
  away: '#2fa8a0',
  awayDark: '#1f7a74',
  awayTrim: '#d6fff9',
  ball: '#f5f2e8',
  panel: 'rgba(10, 26, 18, 0.92)',
  panelEdge: '#f2b234',
  text: '#f4f1e6',
  muted: '#b9c4ae',
  gold: '#f2c94c',
  danger: '#e5534b',
  white: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.best';
