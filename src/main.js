import './style.css';
import { GAME_STATE } from './game/constants.js';
import { GameControls } from './game/controls.js';
import { MowgliRunGame } from './game/game.js';

const canvas = document.getElementById('game-canvas');
const appRoot = document.getElementById('app');

// HUD elements
const hudEl = document.getElementById('hud');
const scoreEl = document.getElementById('hud-score');
const distEl = document.getElementById('hud-distance');
const speedEl = document.getElementById('hud-speed');
const pauseBtn = document.getElementById('btn-pause');
const muteBtn = document.getElementById('btn-mute');

// Overlays
const startOverlay = document.getElementById('overlay-start');
const pauseOverlay = document.getElementById('overlay-pause');
const gameOverOverlay = document.getElementById('overlay-gameover');

const startPlayBtn = document.getElementById('btn-start');
const startBestEl = document.getElementById('start-best');
const resumeBtn = document.getElementById('btn-resume');
const restartPauseBtn = document.getElementById('btn-restart-pause');
const playAgainBtn = document.getElementById('btn-play-again');

const goScoreEl = document.getElementById('go-score');
const goDistEl = document.getElementById('go-distance');
const goBestEl = document.getElementById('go-best');
const goReasonEl = document.getElementById('go-reason');

// Touch-only mobile controls (hidden automatically on desktop PCs)
const isTouch = GameControls.isTouchDevice();
if (isTouch) {
  appRoot.dataset.touch = 'true';
}

const game = new MowgliRunGame(canvas, {
  onHud({ score, distance, speedKmh, bestScore }) {
    scoreEl.textContent = score.toLocaleString();
    distEl.textContent = `${distance.toLocaleString()} m`;
    speedEl.textContent = `${speedKmh} km/h`;
    if (startBestEl) {
      startBestEl.textContent = bestScore > 0 ? `Best: ${bestScore.toLocaleString()}` : '';
    }
  },
  onStateChange(state) {
    startOverlay.classList.toggle('hidden', state !== GAME_STATE.READY);
    pauseOverlay.classList.toggle('hidden', state !== GAME_STATE.PAUSED);
    hudEl.classList.toggle('hidden', state === GAME_STATE.READY);
    if (state !== GAME_STATE.GAME_OVER) {
      gameOverOverlay.classList.add('hidden');
    }
    appRoot.dataset.state = state;
  },
  onGameOver({ score, distance, bestScore, reason }) {
    goScoreEl.textContent = score.toLocaleString();
    goDistEl.textContent = `${distance.toLocaleString()} m`;
    goBestEl.textContent = bestScore.toLocaleString();
    goReasonEl.textContent = reason;
    gameOverOverlay.classList.remove('hidden');
  },
  onMuteChange(muted) {
    muteBtn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
    muteBtn.textContent = muted ? '🔇' : '🔊';
  },
});

// Button wiring
startPlayBtn.addEventListener('click', () => game.startGame());
pauseBtn.addEventListener('click', () => game.togglePause());
muteBtn.addEventListener('click', () => game.toggleMute());
resumeBtn.addEventListener('click', () => game.togglePause());
restartPauseBtn.addEventListener('click', () => game.startGame());
playAgainBtn.addEventListener('click', () => game.startGame());

// Mobile on-screen touch button bindings (swipe works anywhere too!)
if (isTouch) {
  game.controls.bindButton(document.getElementById('touch-left'), () => game.requestLaneShift(-1));
  game.controls.bindButton(document.getElementById('touch-right'), () => game.requestLaneShift(1));
  game.controls.bindButton(document.getElementById('touch-jump'), () => game.requestJump());
  game.controls.bindButton(document.getElementById('touch-slide'), () => game.requestSlide());
}
