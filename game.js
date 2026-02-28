const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const speedEl = document.getElementById("speed");
const comboEl = document.getElementById("combo");
const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const finalScoreEl = document.getElementById("finalScore");
const pausedEl = document.getElementById("paused");

const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");

const laneCount = 3;
const laneWidth = canvas.width / laneCount;
const roadPadding = 22;
const carWidth = 64;
const carHeight = 120;

const state = {
  running: false,
  paused: false,
  ended: false,
  score: 0,
  best: Number(localStorage.getItem("apex-best") || 0),
  combo: 1,
  speed: 230,
  targetSpeed: 230,
  nitro: 0,
  roadOffset: 0,
  enemies: [],
  particles: [],
  pickups: [],
  clouds: [],
  player: {
    lane: 1,
    x: laneToX(1),
    y: canvas.height - 150,
    targetX: laneToX(1),
    invulnerable: 0,
  },
  keys: {},
  nearMissCooldown: 0,
  spawnEnemyIn: 0,
  spawnPickupIn: 3,
  lastTime: 0,
};

bestEl.textContent = state.best;
seedClouds();
render(0);

function laneToX(lane) {
  return laneWidth * lane + laneWidth / 2;
}

function seedClouds() {
  state.clouds = Array.from({ length: 8 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    radius: 30 + Math.random() * 50,
    speed: 8 + Math.random() * 12,
  }));
}

function resetGame() {
  Object.assign(state, {
    running: true,
    paused: false,
    ended: false,
    score: 0,
    combo: 1,
    speed: 230,
    targetSpeed: 230,
    nitro: 0,
    roadOffset: 0,
    enemies: [],
    particles: [],
    pickups: [],
    nearMissCooldown: 0,
    spawnEnemyIn: 0.8,
    spawnPickupIn: 4,
    lastTime: 0,
  });
  state.player.lane = 1;
  state.player.x = laneToX(1);
  state.player.targetX = laneToX(1);
  state.player.invulnerable = 0;

  scoreEl.textContent = "0";
  speedEl.textContent = "0";
  comboEl.textContent = "x1";

  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  pausedEl.classList.add("hidden");

  requestAnimationFrame(loop);
}

function endGame() {
  state.running = false;
  state.ended = true;
  state.best = Math.max(state.best, Math.floor(state.score));
  localStorage.setItem("apex-best", String(state.best));
  bestEl.textContent = state.best;
  finalScoreEl.textContent = `Final score: ${Math.floor(state.score)} | Top speed: ${Math.floor(
    state.speed
  )} km/h`;
  gameOverOverlay.classList.remove("hidden");
}

function spawnEnemy() {
  const lane = Math.floor(Math.random() * laneCount);
  const baseTypes = [
    { color: "#ff5c74", width: 60, speedMult: 0.9 },
    { color: "#ffb25f", width: 56, speedMult: 1.05 },
    { color: "#8b7cff", width: 62, speedMult: 0.85 },
  ];
  const type = baseTypes[Math.floor(Math.random() * baseTypes.length)];
  state.enemies.push({
    lane,
    x: laneToX(lane),
    y: -160,
    width: type.width,
    height: 115,
    speed: state.speed * type.speedMult + Math.random() * 40,
    color: type.color,
    passed: false,
  });
}

function spawnPickup() {
  const lane = Math.floor(Math.random() * laneCount);
  state.pickups.push({
    lane,
    x: laneToX(lane),
    y: -60,
    radius: 15,
    spin: 0,
    kind: Math.random() > 0.35 ? "score" : "nitro",
  });
}

function movePlayer(dt) {
  if (state.keys["ArrowLeft"] || state.keys.a) {
    if (state.player.lane > 0) {
      state.player.lane -= 1;
      state.player.targetX = laneToX(state.player.lane);
      state.keys["ArrowLeft"] = false;
      state.keys.a = false;
    }
  }
  if (state.keys["ArrowRight"] || state.keys.d) {
    if (state.player.lane < laneCount - 1) {
      state.player.lane += 1;
      state.player.targetX = laneToX(state.player.lane);
      state.keys["ArrowRight"] = false;
      state.keys.d = false;
    }
  }

  state.player.x += (state.player.targetX - state.player.x) * Math.min(1, dt * 14);
}

function update(dt) {
  if (!state.running || state.paused) return;

  state.nitro = Math.max(0, state.nitro - dt * 20);
  const boosting = state.keys["ArrowUp"] || state.keys.w;
  if (boosting && state.nitro > 0) {
    state.targetSpeed = 360;
    state.nitro -= dt * 35;
    spawnBoostTrail();
  } else {
    state.targetSpeed = Math.min(340, 230 + state.score * 0.08);
  }

  state.speed += (state.targetSpeed - state.speed) * dt * 2.2;
  state.roadOffset += dt * state.speed * 0.9;

  movePlayer(dt);
  state.spawnEnemyIn -= dt;
  state.spawnPickupIn -= dt;
  state.nearMissCooldown -= dt;
  state.player.invulnerable -= dt;

  if (state.spawnEnemyIn <= 0) {
    spawnEnemy();
    state.spawnEnemyIn = Math.max(0.28, 0.95 - state.speed / 540 + Math.random() * 0.4);
  }

  if (state.spawnPickupIn <= 0) {
    spawnPickup();
    state.spawnPickupIn = 5 + Math.random() * 4;
  }

  state.enemies.forEach((enemy) => {
    enemy.y += dt * (state.speed * 0.9 + enemy.speed);
  });

  state.pickups.forEach((pickup) => {
    pickup.y += dt * (state.speed + 80);
    pickup.spin += dt * 7;
  });

  detectEvents();
  updateParticles(dt);
  updateClouds(dt);

  state.enemies = state.enemies.filter((enemy) => enemy.y < canvas.height + 180);
  state.pickups = state.pickups.filter((pickup) => pickup.y < canvas.height + 40);

  state.score += dt * (state.speed * 0.09 * state.combo);
  scoreEl.textContent = Math.floor(state.score);
  speedEl.textContent = Math.floor(state.speed);
  comboEl.textContent = `x${state.combo.toFixed(1)}`;
}

function detectEvents() {
  const playerBox = {
    x: state.player.x - carWidth / 2 + 6,
    y: state.player.y - carHeight / 2 + 12,
    w: carWidth - 12,
    h: carHeight - 20,
  };

  for (const enemy of state.enemies) {
    const enemyBox = {
      x: enemy.x - enemy.width / 2,
      y: enemy.y - enemy.height / 2,
      w: enemy.width,
      h: enemy.height,
    };

    if (isColliding(playerBox, enemyBox) && state.player.invulnerable <= 0) {
      burst(enemy.x, enemy.y, "#ff5f71", 35);
      endGame();
      return;
    }

    const laneDistance = Math.abs(enemy.x - state.player.x);
    const verticalDistance = Math.abs(enemy.y - state.player.y);
    if (
      !enemy.passed &&
      enemy.y > state.player.y - 15 &&
      laneDistance < 80 &&
      verticalDistance < 90 &&
      !isColliding(playerBox, enemyBox) &&
      state.nearMissCooldown <= 0
    ) {
      enemy.passed = true;
      state.combo = Math.min(5, state.combo + 0.3);
      state.score += 120 * state.combo;
      state.nearMissCooldown = 0.28;
      burst(state.player.x, state.player.y - 35, "#ffe577", 10);
    }

    if (enemy.y > state.player.y + 200 && !enemy.passed) {
      enemy.passed = true;
      state.combo = Math.max(1, state.combo - 0.1);
    }
  }

  for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
    const p = state.pickups[i];
    const dx = p.x - state.player.x;
    const dy = p.y - state.player.y;
    if (Math.hypot(dx, dy) < 45) {
      if (p.kind === "nitro") {
        state.nitro = Math.min(100, state.nitro + 65);
        burst(p.x, p.y, "#60d2ff", 18);
      } else {
        state.score += 200 * state.combo;
        burst(p.x, p.y, "#fce27a", 15);
      }
      state.pickups.splice(i, 1);
    }
  }
}

function isColliding(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    state.particles.push({
      x,
      y,
      dx: (Math.random() - 0.5) * 260,
      dy: (Math.random() - 0.5) * 260,
      life: 0.55 + Math.random() * 0.45,
      color,
      size: 2 + Math.random() * 4,
    });
  }
}

function spawnBoostTrail() {
  state.particles.push({
    x: state.player.x,
    y: state.player.y + carHeight / 2 - 8,
    dx: (Math.random() - 0.5) * 60,
    dy: 180 + Math.random() * 70,
    life: 0.2,
    color: "#78dbff",
    size: 2 + Math.random() * 2,
  });
}

function updateParticles(dt) {
  state.particles.forEach((p) => {
    p.life -= dt;
    p.x += p.dx * dt;
    p.y += p.dy * dt;
    p.dy *= 0.97;
  });
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateClouds(dt) {
  for (const cloud of state.clouds) {
    cloud.y += cloud.speed * dt;
    if (cloud.y > canvas.height + cloud.radius) {
      cloud.y = -cloud.radius;
      cloud.x = Math.random() * canvas.width;
    }
  }
}

function drawBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, "#12213a");
  grad.addColorStop(0.45, "#0f1c33");
  grad.addColorStop(1, "#070d18");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.globalAlpha = 0.12;
  for (const cloud of state.clouds) {
    ctx.beginPath();
    ctx.fillStyle = "#8ea8d6";
    ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#1f2732";
  ctx.fillRect(roadPadding, 0, canvas.width - roadPadding * 2, canvas.height);

  ctx.strokeStyle = "#a7b2c4";
  ctx.lineWidth = 4;
  ctx.setLineDash([28, 22]);
  ctx.lineDashOffset = -state.roadOffset;
  for (let i = 1; i < laneCount; i += 1) {
    const x = laneWidth * i;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.fillStyle = "#2f3e55";
  ctx.fillRect(roadPadding - 8, 0, 6, canvas.height);
  ctx.fillRect(canvas.width - roadPadding + 2, 0, 6, canvas.height);
}

function drawCar(x, y, width, height, color, player = false) {
  ctx.save();
  ctx.translate(x, y);

  const glow = player ? 14 + state.nitro * 0.12 : 6;
  ctx.shadowBlur = glow;
  ctx.shadowColor = player ? "#75d5ff" : color;

  ctx.fillStyle = color;
  roundRect(-width / 2, -height / 2, width, height, 13);
  ctx.fill();

  ctx.fillStyle = "#0f1726";
  roundRect(-width / 2 + 7, -height / 2 + 14, width - 14, 32, 8);
  roundRect(-width / 2 + 7, 8, width - 14, 30, 8);
  ctx.fill();

  ctx.fillStyle = player ? "#ffe273" : "#ffc8cf";
  ctx.fillRect(-width / 2 + 8, -height / 2 + 4, 12, 6);
  ctx.fillRect(width / 2 - 20, -height / 2 + 4, 12, 6);

  ctx.fillStyle = "#090d18";
  ctx.fillRect(-width / 2 - 4, -height / 2 + 13, 5, 26);
  ctx.fillRect(width / 2 - 1, -height / 2 + 13, 5, 26);
  ctx.fillRect(-width / 2 - 4, height / 2 - 39, 5, 26);
  ctx.fillRect(width / 2 - 1, height / 2 - 39, 5, 26);

  if (player && state.nitro > 0) {
    ctx.fillStyle = "rgba(117, 217, 255, 0.6)";
    ctx.beginPath();
    ctx.moveTo(-10, height / 2 - 6);
    ctx.lineTo(0, height / 2 + 16 + Math.random() * 8);
    ctx.lineTo(10, height / 2 - 6);
    ctx.closePath();
    ctx.fill();
  }

  if (player && state.player.invulnerable > 0 && Math.floor(state.player.invulnerable * 20) % 2) {
    ctx.strokeStyle = "#fef59b";
    ctx.lineWidth = 3;
    roundRect(-width / 2 - 5, -height / 2 - 5, width + 10, height + 10, 14);
    ctx.stroke();
  }

  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPickups() {
  for (const pickup of state.pickups) {
    ctx.save();
    ctx.translate(pickup.x, pickup.y);
    ctx.rotate(pickup.spin);
    const isNitro = pickup.kind === "nitro";
    ctx.shadowBlur = 12;
    ctx.shadowColor = isNitro ? "#67d5ff" : "#ffe58f";
    ctx.fillStyle = isNitro ? "#58d2ff" : "#ffd969";
    ctx.beginPath();
    ctx.arc(0, 0, pickup.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#173050";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isNitro ? "N" : "★", 0, 1);
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.5);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawNitroMeter() {
  const w = canvas.width - 38;
  const h = 16;
  const x = 19;
  const y = canvas.height - 30;

  ctx.fillStyle = "rgba(5, 10, 20, 0.5)";
  roundRect(x, y, w, h, 7);
  ctx.fill();

  const pct = Math.max(0, Math.min(1, state.nitro / 100));
  const meterColor = pct > 0.2 ? "#5fd4ff" : "#ff9f57";
  ctx.fillStyle = meterColor;
  roundRect(x + 2, y + 2, (w - 4) * pct, h - 4, 5);
  ctx.fill();

  ctx.fillStyle = "#d9e8ff";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("NITRO", canvas.width / 2, y + 12);
}

function render() {
  drawBackground();

  for (const enemy of state.enemies) {
    drawCar(enemy.x, enemy.y, enemy.width, enemy.height, enemy.color, false);
  }

  drawPickups();
  drawCar(state.player.x, state.player.y, carWidth, carHeight, "#52b7ff", true);
  drawParticles();
  drawNitroMeter();
}

function loop(timestamp) {
  if (!state.running) return;
  if (!state.lastTime) state.lastTime = timestamp;
  const dt = Math.min(0.033, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  update(dt);
  render();

  if (state.running) {
    requestAnimationFrame(loop);
  }
}

document.addEventListener("keydown", (event) => {
  const key = event.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", " "].includes(key)) {
    event.preventDefault();
  }

  if (key === " " && state.running) {
    state.paused = !state.paused;
    pausedEl.classList.toggle("hidden", !state.paused);
    if (!state.paused) {
      state.lastTime = 0;
      requestAnimationFrame(loop);
    }
  }

  state.keys[key] = true;
  state.keys[key.toLowerCase()] = true;
});

document.addEventListener("keyup", (event) => {
  const key = event.key;
  state.keys[key] = false;
  state.keys[key.toLowerCase()] = false;
});

startBtn.addEventListener("click", resetGame);
restartBtn.addEventListener("click", resetGame);
