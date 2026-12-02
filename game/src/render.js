// Everything the player sees: the night circuit, the cars and the HUD, all painted on one
// canvas in the world's 1280x720 logical coordinates and scaled to the window. The HUD is
// drawn on the canvas too, so a screenshot always shows the lap counter, the speed and the
// finish line exactly as the player sees them.

import { CAR, FONT, PALETTE, RACE, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

/** Milliseconds as M:SS.mmm, the format the lap timers use. */
export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const millis = Math.floor(ms % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Pixels per second as km/h, on the game's own scale (1 px/s ≈ 0.55 km/h). */
export function speedKmh(speed) {
  return Math.round(Math.abs(speed) * 0.55);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const deviceRatio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = WORLD.width * deviceRatio;
  canvas.height = WORLD.height * deviceRatio;
  ctx.scale(deviceRatio, deviceRatio);

  /** Trace the centreline as a canvas path. */
  function traceCentreline(samples) {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let index = 1; index < samples.length; index += 1) ctx.lineTo(samples[index].x, samples[index].y);
    ctx.closePath();
  }

  /** Trace a line offset from the centreline by `distance` along each sample's normal. */
  function traceOffset(samples, distance) {
    ctx.beginPath();
    ctx.moveTo(samples[0].x + samples[0].nx * distance, samples[0].y + samples[0].ny * distance);
    for (let index = 1; index < samples.length; index += 1) {
      const sample = samples[index];
      ctx.lineTo(sample.x + sample.nx * distance, sample.y + sample.ny * distance);
    }
    ctx.closePath();
  }

  function drawGround(track) {
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // Faint darker patches break up the flat ground, like lit and unlit grass.
    ctx.fillStyle = PALETTE.groundPatch;
    for (const patch of [[180, 560, 150], [1080, 120, 130], [640, 330, 170], [300, 90, 110], [980, 640, 120]]) {
      ctx.beginPath();
      ctx.ellipse(patch[0], patch[1], patch[2], patch[2] * 0.6, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Floodlight pools: soft amber glows dotted around the circuit.
    for (const light of [[240, 220], [700, 90], [1040, 330], [880, 560], [420, 620], [140, 380]]) {
      const glow = ctx.createRadialGradient(light[0], light[1], 4, light[0], light[1], 130);
      glow.addColorStop(0, 'rgba(255, 176, 32, 0.10)');
      glow.addColorStop(1, 'rgba(255, 176, 32, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(light[0] - 130, light[1] - 130, 260, 260);
    }
    drawDecorations(track);
  }

  function drawDecorations(track) {
    for (const item of track.decorations) {
      if (item.kind === 'tree') {
        ctx.fillStyle = PALETTE.treeDark;
        ctx.beginPath();
        ctx.arc(item.x + 2, item.y + 3, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.tree;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(61, 255, 158, 0.25)';
        ctx.beginPath();
        ctx.arc(item.x - item.size * 0.3, item.y - item.size * 0.3, item.size * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = PALETTE.tyre;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PALETTE.tyreRing;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size * 0.55, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawTrack(track) {
    const samples = track.samples;
    const half = RACE.trackHalfWidth;
    // Neon halo under the asphalt, then the asphalt itself.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(34, 230, 255, 0.16)';
    ctx.lineWidth = half * 2 + 14;
    traceCentreline(samples);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = half * 2;
    traceCentreline(samples);
    ctx.stroke();
    // Asphalt edge shading.
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = 4;
    traceOffset(samples, half - 3);
    ctx.stroke();
    traceOffset(samples, -half + 3);
    ctx.stroke();
    // Red/white kerbs on both edges: two dashed strokes, the white one offset half a dash.
    for (const side of [1, -1]) {
      ctx.lineWidth = 8;
      ctx.setLineDash([20, 20]);
      ctx.strokeStyle = PALETTE.kerbRed;
      traceOffset(samples, side * (half - 2));
      ctx.stroke();
      ctx.strokeStyle = PALETTE.kerbWhite;
      ctx.setLineDash([20, 20]);
      ctx.lineDashOffset = 20;
      traceOffset(samples, side * (half - 2));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
    // Centre dashes.
    ctx.strokeStyle = PALETTE.centreDash;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    traceCentreline(samples);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    drawStartLine(track);
    drawCheckpointMarkers(track);
  }

  /** The chequered start/finish line across the track at the first sample. */
  function drawStartLine(track) {
    const sample = track.samples[0];
    const half = RACE.trackHalfWidth;
    const square = 9;
    const cols = Math.floor((half * 2) / square);
    ctx.save();
    ctx.translate(sample.x, sample.y);
    ctx.rotate(sample.angle);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.startLine : '#14161f';
        ctx.fillRect(-half + col * square, -square + row * square, square, square);
      }
    }
    ctx.restore();
    // A gantry label over the line so it reads as a finish line, not a stripe.
    ctx.save();
    ctx.translate(sample.x, sample.y);
    ctx.rotate(sample.angle);
    ctx.fillStyle = PALETTE.neonPink;
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 0, -half - 12);
    ctx.restore();
  }

  /** Small glowing diamonds on the track edge at the three quarter checkpoints. */
  function drawCheckpointMarkers(track) {
    ctx.fillStyle = PALETTE.neonCyan;
    for (const index of track.checkpoints) {
      const sample = track.samples[index];
      for (const side of [1, -1]) {
        const x = sample.x + sample.nx * side * (RACE.trackHalfWidth - 8);
        const y = sample.y + sample.ny * side * (RACE.trackHalfWidth - 8);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }
    }
  }

  function drawSkidMarks(marks) {
    ctx.fillStyle = '#05070d';
    for (const mark of marks) {
      ctx.globalAlpha = Math.max(0, 0.5 * (1 - mark.age / 4));
      ctx.beginPath();
      ctx.arc(mark.x, mark.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** One car: neon underglow, headlight cone, body, cabin, spoiler and number plate. */
  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Headlight cone, reaching ahead into the night.
    const beam = ctx.createLinearGradient(CAR.length / 2, 0, CAR.length / 2 + 150, 0);
    beam.addColorStop(0, 'rgba(255, 244, 200, 0.20)');
    beam.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2, -5);
    ctx.lineTo(CAR.length / 2 + 150, -42);
    ctx.lineTo(CAR.length / 2 + 150, 42);
    ctx.lineTo(CAR.length / 2, 5);
    ctx.closePath();
    ctx.fill();
    // Underglow.
    ctx.shadowColor = car.colour;
    ctx.shadowBlur = isPlayer ? 26 : 16;
    ctx.fillStyle = car.colour;
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Body shading and cabin.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width * 0.45, 7);
    ctx.fill();
    ctx.fillStyle = '#10131f';
    roundRect(-CAR.length / 2 + 9, -CAR.width / 2 + 4, 13, CAR.width - 8, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 220, 255, 0.75)';
    roundRect(-CAR.length / 2 + 11, -CAR.width / 2 + 6, 9, CAR.width - 12, 3);
    ctx.fill();
    // Spoiler and headlights.
    ctx.fillStyle = '#10131f';
    ctx.fillRect(-CAR.length / 2 - 3, -CAR.width / 2 - 1, 4, CAR.width + 2);
    ctx.fillStyle = '#fff6c8';
    ctx.beginPath();
    ctx.arc(CAR.length / 2 - 1, -CAR.width / 2 + 4, 2.4, 0, Math.PI * 2);
    ctx.arc(CAR.length / 2 - 1, CAR.width / 2 - 4, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Name tag over rivals, so the player knows who is ahead.
    if (!isPlayer) {
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(242, 246, 255, 0.85)';
      ctx.fillText(car.name, car.x, car.y - 20);
    }
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  /** Speed streaks trailing the player when the car is flat out. */
  function drawSpeedLines(car) {
    if (Math.abs(car.speed) < 300) return;
    const strength = (Math.abs(car.speed) - 300) / 130;
    ctx.strokeStyle = `rgba(242, 246, 255, ${0.35 * strength})`;
    ctx.lineWidth = 2;
    for (let index = 0; index < 10; index += 1) {
      const spread = (index - 5) * 26;
      const behind = 60 + (index % 4) * 26;
      const x = car.x - Math.cos(car.angle) * behind - Math.sin(car.angle) * spread;
      const y = car.y - Math.sin(car.angle) * behind + Math.cos(car.angle) * spread;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(car.angle) * 34, y - Math.sin(car.angle) * 34);
      ctx.stroke();
    }
  }

  function panel(x, y, width, height) {
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(x, y, width, height, 10);
    ctx.fill();
  }

  function drawHud(state, screen) {
    const player = state.player;
    // Top-left: lap and position.
    panel(18, 16, 196, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText('LAP', 34, 38);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 34px ${FONT}`;
    const lapShown = Math.min(player.lap, RACE.laps);
    ctx.fillText(`${lapShown} / ${RACE.laps}`, 34, 72);
    ctx.fillStyle = state.position === 1 ? PALETTE.hudGood : PALETTE.neonAmber;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(`P${state.position}/4`, 138, 70);

    // Top-right: speed.
    panel(WORLD.width - 214, 16, 196, 86);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText('SPEED', WORLD.width - 34, 38);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(String(speedKmh(player.speed)), WORLD.width - 78, 72);
    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('km/h', WORLD.width - 34, 70);
    // Speed bar under the number.
    const ratio = Math.abs(player.speed) / CAR.topSpeed;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    roundRect(WORLD.width - 198, 88, 164, 6, 3);
    ctx.fill();
    ctx.fillStyle = player.offTrack ? PALETTE.hudWarn : PALETTE.neonCyan;
    roundRect(WORLD.width - 198, 88, 164 * Math.min(1, ratio), 6, 3);
    ctx.fill();

    // Top-centre: race progress — one dot per car on the lap bar.
    const barX = 300;
    const barWidth = WORLD.width - 600;
    panel(barX - 12, 16, barWidth + 24, 46);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    roundRect(barX, 36, barWidth, 6, 3);
    ctx.fill();
    for (const car of state.cars) {
      const overall = ((car.lap - 1) + car.lapProgress) / RACE.laps;
      const dotX = barX + Math.min(1, Math.max(0, overall)) * barWidth;
      ctx.fillStyle = car.colour;
      ctx.beginPath();
      ctx.arc(dotX, 39, car === player ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5, 7, 13, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText('RACE PROGRESS', barX + barWidth / 2, 30);

    drawMinimap(state);
    drawLapTimes(state);

    if (state.missedCheckpoint && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.hudWarn;
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText('CHECKPOINT MISSED — THIS LAP WILL NOT COUNT', WORLD.width / 2, 116);
    }
    if (player.offTrack && screen === SCREEN_PLAY && Math.abs(player.speed) > 60) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.hudWarn;
      ctx.font = `800 16px ${FONT}`;
      ctx.fillText('OFF TRACK — SLOWING DOWN', WORLD.width / 2, 140);
    }
  }

  /** The whole circuit, shrunk into the bottom-left corner, with a dot per car. */
  function drawMinimap(state) {
    const samples = state.track.samples;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const sample of samples) {
      minX = Math.min(minX, sample.x);
      minY = Math.min(minY, sample.y);
      maxX = Math.max(maxX, sample.x);
      maxY = Math.max(maxY, sample.y);
    }
    const boxX = 18;
    const boxY = WORLD.height - 148;
    const boxWidth = 216;
    const boxHeight = 130;
    panel(boxX, boxY, boxWidth, boxHeight);
    const scale = Math.min((boxWidth - 28) / (maxX - minX), (boxHeight - 34) / (maxY - minY));
    const offsetX = boxX + 14 + ((boxWidth - 28) - (maxX - minX) * scale) / 2 - minX * scale;
    const offsetY = boxY + 24 + ((boxHeight - 34) - (maxY - minY) * scale) / 2 - minY * scale;
    ctx.strokeStyle = 'rgba(242, 246, 255, 0.75)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(samples[0].x * scale + offsetX, samples[0].y * scale + offsetY);
    for (let index = 1; index < samples.length; index += 1) {
      ctx.lineTo(samples[index].x * scale + offsetX, samples[index].y * scale + offsetY);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.neonCyan;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.colour;
      ctx.beginPath();
      ctx.arc(car.x * scale + offsetX, car.y * scale + offsetY, car === state.player ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText('CIRCUIT MAP', boxX + 12, boxY + 14);
  }

  /** Current, last and best lap times, bottom-right. */
  function drawLapTimes(state) {
    const boxWidth = 216;
    panel(WORLD.width - boxWidth - 18, WORLD.height - 148, boxWidth, 130);
    const x = WORLD.width - boxWidth - 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText('LAP TIMES', x, WORLD.height - 128);
    const rows = [
      ['CURRENT', formatTime(state.currentLapMs)],
      ['LAST', formatTime(state.lastLapMs)],
      ['BEST', formatTime(state.bestLapMs)],
    ];
    rows.forEach((row, index) => {
      const y = WORLD.height - 104 + index * 28;
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(row[0], x, y);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(row[1], WORLD.width - 34, y);
      ctx.textAlign = 'left';
    });
  }

  function drawCountdown(state) {
    if (state.phase !== 'countdown') return;
    const shown = state.countdownShown;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5, 7, 13, 0.45)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = PALETTE.neonPink;
    ctx.shadowColor = PALETTE.neonPink;
    ctx.shadowBlur = 34;
    ctx.font = `800 150px ${FONT}`;
    ctx.fillText(String(shown), WORLD.width / 2, WORLD.height / 2 + 50);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('GET READY', WORLD.width / 2, WORLD.height / 2 + 110);
  }

  function drawGoFlash(state) {
    if (state.phase !== 'racing' || state.raceTimeMs > 900) return;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudGood;
    ctx.shadowColor = PALETTE.hudGood;
    ctx.shadowBlur = 30;
    ctx.font = `800 110px ${FONT}`;
    ctx.fillText('GO!', WORLD.width / 2, WORLD.height / 2 + 40);
    ctx.shadowBlur = 0;
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(5, 8, 18, 0.78)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 28;
    ctx.font = `800 84px ${FONT}`;
    ctx.fillText(title, WORLD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `400 22px ${FONT}`;
    lines.forEach((line, index) => {
      ctx.fillText(line, WORLD.width / 2, 320 + index * 36);
    });
  }

  function drawTitle(state, bestMs) {
    overlay('NEON APEX', ['MIDNIGHT CIRCUIT  •  3 LAPS  •  BEAT THE RIVALS', ''], PALETTE.titleGlow);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('PRESS ENTER TO RACE', WORLD.width / 2, 420);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText('↑ / W accelerate    ↓ / S brake & reverse    ← → / A D steer', WORLD.width / 2, 470);
    ctx.fillText('P pause    R restart    M mute    Pass all 3 checkpoints or the lap does not count', WORLD.width / 2, 502);
    if (bestMs > 0) {
      ctx.fillStyle = PALETTE.hudGood;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(`BEST RACE: ${formatTime(bestMs)}`, WORLD.width / 2, 556);
    }
  }

  function drawPaused() {
    overlay('PAUSED', ['Press P to keep racing', 'Press R to restart the race'], PALETTE.neonAmber);
  }

  function drawFinished(state, bestMs) {
    const place = state.position === 1 ? '1st' : state.position === 2 ? '2nd' : state.position === 3 ? '3rd' : '4th';
    const headline = state.position === 1 ? 'YOU WIN THE NIGHT!' : `FINISHED ${place.toUpperCase()}`;
    overlay(headline, [
      `TOTAL TIME  ${formatTime(state.totalTimeMs)}`,
      `BEST LAP  ${formatTime(state.bestLapMs)}`,
      bestMs > 0 ? `YOUR BEST RACE  ${formatTime(bestMs)}` : '',
      '',
      'PRESS ENTER TO RACE AGAIN',
    ].filter((line) => line !== ''), state.position === 1 ? PALETTE.hudGood : PALETTE.neonCyan);
  }

  /** Paint one frame: the world, then the HUD, then the screen overlay. */
  function draw(state, screen, bestMs) {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    drawGround(state.track);
    drawTrack(state.track);
    drawSkidMarks(state.skidMarks);
    drawSpeedLines(state.player);
    for (const car of state.cars) drawCar(car, car === state.player);
    if (screen !== SCREEN_TITLE) drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, bestMs);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_FINISHED) drawFinished(state, bestMs);
    else {
      drawCountdown(state);
      drawGoFlash(state);
    }
  }

  return { draw };
}
