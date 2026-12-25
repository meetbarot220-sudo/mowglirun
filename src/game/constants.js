// Shared configuration and geometry single-source-of-truth for Mowgli Run.
// Keeping lane widths, segment sizes, and player hitboxes in one place ensures
// lanes, meshes, gaps, and collision detection remain perfectly aligned.

export const LANE_WIDTH = 2.65;
export const LANES = [-LANE_WIDTH, 0, LANE_WIDTH]; // Left (0), Middle (1), Right (2)

export const TRACK_WIDTH = LANE_WIDTH * 3 + 1.3; // 9.25m playable bed + curbs
export const SEGMENT_LENGTH = 26;
export const SEGMENTS_AHEAD = 8;
export const SEGMENTS_BEHIND = 2;

// Movement & physics
export const BASE_SPEED = 17.5;
export const MAX_SPEED = 42.0;
export const SPEED_ACCEL = 0.42; // m/s per second of play (gradual ramp)
export const LANE_SWITCH_SPEED = 16.5; // spring/lerp feel
export const JUMP_VELOCITY = 14.2;
export const GRAVITY = 38.0;
export const FAST_FALL_GRAVITY = 82.0;
export const SLIDE_DURATION = 0.72; // seconds
export const INPUT_BUFFER_TIME = 0.16; // queued jump/slide/turn forgiveness

// Player collision dimensions (slightly generous vs rendered silhouette)
export const PLAYER_HALF_WIDTH = 0.34;
export const PLAYER_HALF_DEPTH = 0.32;
export const PLAYER_STAND_HEIGHT = 1.62;
export const PLAYER_SLIDE_HEIGHT = 0.72;

// World heights
export const GROUND_Y = 0;
export const FALL_DEATH_Y = -5.5;
export const RIVER_Y = -2.9;

// Biomes
export const BIOME = {
  TRAIL: 'trail',
  RUINS: 'ruins',
  BRIDGE: 'bridge',
  FLOODED: 'flooded',
};

// Game states
export const GAME_STATE = {
  READY: 'ready',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'game_over',
};

// Character palette
export const PALETTE = {
  skin: 0xa66940,
  hair: 0x1f1916,
  loincloth: 0xd93526,
  gold: 0xf4b942,
};

export const STORAGE_KEYS = {
  BEST_SCORE: 'mowgli_run_best_score_v1',
  BEST_DIST: 'mowgli_run_best_dist_v1',
  MUTED: 'mowgli_run_muted_v1',
};
