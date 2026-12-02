// Keyboard input: arrows and WASD drive, P or Escape pauses, R restarts, M mutes, and
// Enter or Space confirms on the title and finish screens. Actions are consumed once per
// read, so a held key does not repeat a menu press.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  r: ACTION_RESTART,
  R: ACTION_RESTART,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
};

export function createInput(target) {
  const held = new Set();
  let queued = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.key);
    const action = KEY_ACTIONS[event.key];
    if (action !== undefined) {
      queued |= action;
      event.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.key);
  }

  function onBlur() {
    held.clear();
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  function isDown(...keys) {
    return keys.some((key) => held.has(key));
  }

  return {
    /** -1 to 1: how hard the driver is steering (left negative, right positive). */
    steer() {
      const left = isDown('ArrowLeft', 'a', 'A') ? 1 : 0;
      const right = isDown('ArrowRight', 'd', 'D') ? 1 : 0;
      return right - left;
    },
    /** True while the driver holds the accelerator. */
    throttle() {
      return isDown('ArrowUp', 'w', 'W');
    },
    /** True while the driver holds the brake / reverse. */
    brake() {
      return isDown('ArrowDown', 's', 'S');
    },
    /** Actions pressed since the last read; reading clears them. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
