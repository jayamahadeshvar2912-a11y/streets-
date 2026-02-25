const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const speedEl = document.getElementById("speed");
const startButton = document.getElementById("startButton");
const messageEl = document.getElementById("message");

const state = {
  running: false,
  gameOver: false,
  score: 0,
  best: Number(localStorage.getItem("neonStreetBest") || 0),
  distance: 0,
  baseSpeed: 220,
  speed: 220,
  maxSpeed: 480,
  laneCount: 3,
  laneWidth: canvas.width / 3,
  roadOffset: 0,
  spawnTimer: 0,
  spawnDelay: 0.75,
  nitro: 100,
};

const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
  nitro: false,
};

const player = {
  lane: 1,
  x: canvas.width / 2,
  y: canvas.height - 140,
  width: 64,
  height: 108,
  color: "#22d3ee",
};

const traffic = [];
let lastTimestamp = 0;

bestEl.textContent = state.best.toString();
render();

startButton.addEventListener("click", startGame);
window.addEventListener("keydown", (event) => handleInput(event, true));
window.addEventListener("keyup", (event) => handleInput(event, false));

function handleInput(event, isPressed) {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(event.key)) {
    event.preventDefault();
  }

  switch (event.key) {
    case "ArrowLeft":
      keys.left = isPressed;
      break;
    case "ArrowRight":
      keys.right = isPressed;
      break;
    case "ArrowUp":
      keys.up = isPressed;
      break;
    case "ArrowDown":
      keys.down = isPressed;
      break;
    case " ":
      keys.nitro = isPressed;
      break;
    default:
      break;
  }

  if (!state.running && state.gameOver && event.key === "Enter") {
    startGame();
  }
}

function startGame() {
  state.running = true;
  state.gameOver = false;
  state.score = 0;
  state.distance = 0;
  state.speed = state.baseSpeed;
  state.spawnTimer = 0;
  state.spawnDelay = 0.7;
  state.nitro = 100;
  traffic.length = 0;
  player.lane = 1;
  player.x = laneCenter(player.lane);
  messageEl.textContent = "";
  startButton.textContent = "Restart race";
  if (!lastTimestamp) {
    lastTimestamp = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function gameLoop(timestamp) {
  const delta = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
  lastTimestamp = timestamp;

  if (state.running) {
    update(delta);
  }

  render();
  requestAnimationFrame(gameLoop);
}

function update(delta) {
  if (keys.left) {
    player.lane = Math.max(0, player.lane - 8 * delta);
  }

  if (keys.right) {
    player.lane = Math.min(state.laneCount - 1, player.lane + 8 * delta);
  }

  player.x += (laneCenter(player.lane) - player.x) * Math.min(1, 14 * delta);

  const accel = keys.up ? 220 : 55;
  const brake = keys.down ? 300 : 0;
  state.speed += (accel - brake) * delta;

  const nitroBoost = keys.nitro && state.nitro > 0 ? 250 : 0;
  if (nitroBoost) {
    state.nitro = Math.max(0, state.nitro - 40 * delta);
  } else {
    state.nitro = Math.min(100, state.nitro + 12 * delta);
  }

  state.speed = clamp(state.speed, state.baseSpeed * 0.65, state.maxSpeed + nitroBoost);
  state.roadOffset += state.speed * delta;
  state.distance += state.speed * delta;
  state.score = Math.floor(state.distance / 12 + state.nitro);

  scoreEl.textContent = state.score.toString();
  speedEl.textContent = Math.round((state.speed / state.maxSpeed) * 180 + 40).toString();

  state.spawnTimer += delta;
  state.spawnDelay = Math.max(0.3, 0.75 - state.distance / 12000);
  if (state.spawnTimer >= state.spawnDelay) {
    state.spawnTimer = 0;
    spawnTraffic();
  }

  for (let i = traffic.length - 1; i >= 0; i -= 1) {
    const vehicle = traffic[i];
    vehicle.y += (state.speed - vehicle.speed) * delta;

    if (vehicle.y > canvas.height + 160) {
      traffic.splice(i, 1);
      continue;
    }

    if (isColliding(player, vehicle)) {
      finishRace();
      return;
    }
  }
}

function laneCenter(laneIndex) {
  return state.laneWidth * laneIndex + state.laneWidth / 2;
}

function spawnTraffic() {
  const lane = Math.floor(Math.random() * state.laneCount);
  const types = [
    { width: 56, height: 96, color: "#f97316", speed: rand(120, 230) },
    { width: 60, height: 112, color: "#38bdf8", speed: rand(150, 260) },
    { width: 70, height: 124, color: "#f43f5e", speed: rand(100, 180) },
    { width: 52, height: 88, color: "#84cc16", speed: rand(180, 290) },
  ];

  const template = types[Math.floor(Math.random() * types.length)];

  const tooClose = traffic.some(
    (vehicle) => Math.abs(vehicle.lane - lane) < 0.35 && vehicle.y < 220,
  );

  if (tooClose) {
    return;
  }

  traffic.push({
    lane,
    x: laneCenter(lane),
    y: -160,
    width: template.width,
    height: template.height,
    color: template.color,
    speed: template.speed,
  });
}

function finishRace() {
  state.running = false;
  state.gameOver = true;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem("neonStreetBest", state.best.toString());
    bestEl.textContent = state.best.toString();
  }

  messageEl.textContent = `Crash! Score ${state.score}. Press Enter or Restart race.`;
}

function render() {
  drawBackground();
  drawRoad();
  for (const vehicle of traffic) {
    drawCar(vehicle, false);
  }
  drawCar(player, true);
  drawEffects();

  if (!state.running && !state.gameOver) {
    drawOverlay("Neon Street Sprint", "Start the race and avoid traffic.");
  }
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#020617");
  gradient.addColorStop(1, "#0f172a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 28; i += 1) {
    const x = (i * 143 + state.roadOffset * 0.1) % (canvas.width + 120) - 60;
    const y = (i * 251 + state.roadOffset * 0.22) % (canvas.height + 260) - 130;
    ctx.fillStyle = "rgba(125,211,252,0.08)";
    ctx.fillRect(x, y, 7, 24);
  }
}

function drawRoad() {
  const curb = 50;
  const roadWidth = canvas.width - curb * 2;
  ctx.fillStyle = "#111827";
  ctx.fillRect(curb, 0, roadWidth, canvas.height);

  ctx.fillStyle = "#374151";
  ctx.fillRect(curb - 10, 0, 10, canvas.height);
  ctx.fillRect(canvas.width - curb, 0, 10, canvas.height);

  ctx.strokeStyle = "rgba(148,163,184,0.6)";
  ctx.lineWidth = 3;
  const laneGap = roadWidth / state.laneCount;

  for (let i = 1; i < state.laneCount; i += 1) {
    const x = curb + laneGap * i;
    for (let segment = 0; segment < 18; segment += 1) {
      const y = ((segment * 60 + state.roadOffset * 1.2) % (canvas.height + 80)) - 80;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 34);
      ctx.stroke();
    }
  }
}

function drawCar(car, isPlayer) {
  const x = car.x - car.width / 2;
  const y = car.y - car.height / 2;

  ctx.save();
  ctx.translate(car.x, car.y);
  if (isPlayer) {
    ctx.rotate((player.x - laneCenter(player.lane)) * -0.005);
  }
  ctx.translate(-car.x, -car.y);

  const bodyGradient = ctx.createLinearGradient(x, y, x + car.width, y + car.height);
  bodyGradient.addColorStop(0, shade(car.color, -22));
  bodyGradient.addColorStop(1, shade(car.color, 18));

  ctx.fillStyle = bodyGradient;
  roundRect(ctx, x, y, car.width, car.height, 16);
  ctx.fill();

  ctx.fillStyle = "rgba(15,23,42,0.8)";
  roundRect(ctx, x + car.width * 0.18, y + car.height * 0.14, car.width * 0.64, car.height * 0.28, 8);
  ctx.fill();

  ctx.fillStyle = "rgba(248,250,252,0.16)";
  roundRect(ctx, x + car.width * 0.24, y + car.height * 0.5, car.width * 0.52, car.height * 0.16, 6);
  ctx.fill();

  drawWheel(x + 8, y + 16, car.height - 32);
  drawWheel(x + car.width - 8, y + 16, car.height - 32);

  if (isPlayer) {
    ctx.fillStyle = "rgba(34,211,238,0.6)";
    ctx.beginPath();
    ctx.moveTo(car.x, y + car.height + 8);
    ctx.lineTo(car.x - 16, y + car.height + 36 + Math.random() * 10);
    ctx.lineTo(car.x + 16, y + car.height + 36 + Math.random() * 10);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawWheel(x, y, h) {
  ctx.fillStyle = "#020617";
  roundRect(ctx, x - 4, y, 8, h, 6);
  ctx.fill();
}

function drawEffects() {
  const meterWidth = 150;
  const meterX = canvas.width - meterWidth - 20;
  const meterY = 20;

  ctx.fillStyle = "rgba(15,23,42,0.85)";
  roundRect(ctx, meterX, meterY, meterWidth, 18, 9);
  ctx.fill();

  const chargeWidth = (meterWidth - 4) * (state.nitro / 100);
  const nitroGradient = ctx.createLinearGradient(meterX, 0, meterX + meterWidth, 0);
  nitroGradient.addColorStop(0, "#22d3ee");
  nitroGradient.addColorStop(1, "#f97316");
  ctx.fillStyle = nitroGradient;
  roundRect(ctx, meterX + 2, meterY + 2, chargeWidth, 14, 7);
  ctx.fill();

  ctx.font = "12px Inter, sans-serif";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("Nitro", meterX + 8, meterY - 6);

  if (state.gameOver) {
    drawOverlay("Crashed!", "Press Enter or click Restart race.");
  }
}

function drawOverlay(title, subtitle) {
  ctx.fillStyle = "rgba(2, 6, 23, 0.68)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#e2e8f0";
  ctx.textAlign = "center";
  ctx.font = "700 36px Inter, sans-serif";
  ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 20);
  ctx.font = "500 18px Inter, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 18);
  ctx.textAlign = "start";
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.quadraticCurveTo(x + w, y, x + w, y + r);
  context.lineTo(x + w, y + h - r);
  context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  context.lineTo(x + r, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function isColliding(a, b) {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) * 0.4 &&
    Math.abs(a.y - b.y) < (a.height + b.height) * 0.43
  );
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function shade(hex, amount) {
  const color = hex.replace("#", "");
  const base = Number.parseInt(color, 16);
  const r = clamp(((base >> 16) & 0xff) + amount, 0, 255);
  const g = clamp(((base >> 8) & 0xff) + amount, 0, 255);
  const b = clamp((base & 0xff) + amount, 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}
