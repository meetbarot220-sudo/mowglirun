// Unified responsive input manager for PC keyboard and Android touch devices.
// - Instant swipe detection (fires on threshold without waiting for finger lift)
// - Mobile-only on-screen touch button hooks
// - Small input buffer so rapid combos never feel dropped

export class GameControls {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks; // { onLeft, onRight, onJump, onSlide, onPause, onConfirm }

    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchTracking = false;
    this.swipeConsumed = false;
    this.minSwipeDist = 26;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onTouchStart = this._onTouchStart.bind(this);
    this._onTouchMove = this._onTouchMove.bind(this);
    this._onTouchEnd = this._onTouchEnd.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    window.addEventListener('keydown', this._onKeyDown, { passive: false });

    // Prefer touch events when available for ultra-low-latency mobile swipes
    canvas.addEventListener('touchstart', this._onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this._onTouchMove, { passive: false });
    canvas.addEventListener('touchend', this._onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', this._onTouchEnd, { passive: true });

    // Also allow mouse drag/swipe on desktop if someone tests swiping with mouse
    canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  static isTouchDevice() {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    return Boolean(coarse || (hasTouch && window.innerWidth <= 1024));
  }

  _onKeyDown(e) {
    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (e.repeat && (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown')) {
      return;
    }

    switch (code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.cb.onLeft?.();
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.cb.onRight?.();
        break;
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        if (this.cb.onConfirm && this.cb.shouldConfirmOnSpace?.()) {
          this.cb.onConfirm();
        } else {
          this.cb.onJump?.();
        }
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.cb.onSlide?.();
        break;
      case 'KeyP':
      case 'Escape':
        this.cb.onPause?.();
        break;
      case 'Enter':
        this.cb.onConfirm?.();
        break;
      default:
        break;
    }
  }

  _startSwipe(x, y) {
    this.touchStartX = x;
    this.touchStartY = y;
    this.touchTracking = true;
    this.swipeConsumed = false;
  }

  _moveSwipe(x, y) {
    if (!this.touchTracking || this.swipeConsumed) return;
    const dx = x - this.touchStartX;
    const dy = y - this.touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < this.minSwipeDist) return;

    this.swipeConsumed = true;
    if (absX > absY) {
      if (dx > 0) this.cb.onRight?.();
      else this.cb.onLeft?.();
    } else if (dy < 0) {
      this.cb.onJump?.();
    } else {
      this.cb.onSlide?.();
    }
  }

  _endSwipe() {
    this.touchTracking = false;
    this.swipeConsumed = false;
  }

  _onTouchStart(e) {
    if (e.touches.length === 0) return;
    const t = e.touches[0];
    this._startSwipe(t.clientX, t.clientY);
  }

  _onTouchMove(e) {
    if (e.touches.length === 0) return;
    if (this.touchTracking) e.preventDefault();
    const t = e.touches[0];
    this._moveSwipe(t.clientX, t.clientY);
  }

  _onTouchEnd() {
    this._endSwipe();
  }

  _onPointerDown(e) {
    if (e.pointerType === 'touch') return; // handled by touch events
    this._startSwipe(e.clientX, e.clientY);
  }

  _onPointerMove(e) {
    if (e.pointerType === 'touch') return;
    this._moveSwipe(e.clientX, e.clientY);
  }

  _onPointerUp(e) {
    if (e.pointerType === 'touch') return;
    this._endSwipe();
  }

  bindButton(el, action) {
    if (!el) return;
    const handler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      action?.();
    };
    el.addEventListener('pointerdown', handler, { passive: false });
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    this.canvas.removeEventListener('touchstart', this._onTouchStart);
    this.canvas.removeEventListener('touchmove', this._onTouchMove);
    this.canvas.removeEventListener('touchend', this._onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this._onTouchEnd);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
  }
}
