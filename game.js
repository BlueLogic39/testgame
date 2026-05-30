const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const ui = {
  level: document.getElementById("level"),
  hp: document.getElementById("hp"),
  time: document.getElementById("time"),
  kills: document.getElementById("kills"),
  xpFill: document.getElementById("xpFill"),
  build: document.getElementById("build"),
  start: document.getElementById("start"),
  startButton: document.getElementById("startButton"),
  levelUp: document.getElementById("levelUp"),
  choices: document.getElementById("choices"),
  gameOver: document.getElementById("gameOver"),
  endTitle: document.getElementById("endTitle"),
  endText: document.getElementById("endText"),
  restartButton: document.getElementById("restartButton"),
};

const keys = new Set();
const mouse = { x: canvas.width / 2, y: canvas.height / 2 };

let state;
let lastTime = 0;
let animationId = 0;

const upgrades = [
  {
    name: "矢の本数 +1",
    desc: "一度に放つ矢が増える。近距離の制圧力が上がる。",
    apply: (p) => (p.arrows += 1),
  },
  {
    name: "攻撃速度 +18%",
    desc: "矢を撃つ間隔が短くなる。安定して強い。",
    apply: (p) => (p.fireRate *= 0.82),
  },
  {
    name: "ダメージ +25%",
    desc: "全ての矢の威力が増える。硬い敵に効く。",
    apply: (p) => (p.damage *= 1.25),
  },
  {
    name: "貫通 +1",
    desc: "矢が追加で敵を貫く。群れに強い。",
    apply: (p) => (p.pierce += 1),
  },
  {
    name: "移動速度 +15%",
    desc: "包囲されにくくなる。経験値回収も楽になる。",
    apply: (p) => (p.speed *= 1.15),
  },
  {
    name: "最大HP +25",
    desc: "最大HPが増え、少し回復する。",
    apply: (p) => {
      p.maxHp += 25;
      p.hp = Math.min(p.maxHp, p.hp + 25);
    },
  },
  {
    name: "吸血",
    desc: "敵を倒すたびにHPを少し回復する。",
    apply: (p) => (p.lifeSteal += 1.2),
  },
  {
    name: "爆裂矢",
    desc: "敵を倒した場所に小爆発が起きる。",
    apply: (p) => (p.explosion += 1),
  },
  {
    name: "磁力 +40%",
    desc: "経験値を吸い寄せる範囲が広がる。",
    apply: (p) => (p.magnet *= 1.4),
  },
];

function newState() {
  return {
    running: false,
    paused: false,
    won: false,
    elapsed: 0,
    spawnTimer: 0,
    bossSpawned: false,
    enemies: [],
    arrows: [],
    gems: [],
    effects: [],
    kills: 0,
    player: {
      x: canvas.width / 2,
      y: canvas.height / 2,
      radius: 13,
      hp: 100,
      maxHp: 100,
      level: 1,
      xp: 0,
      xpNext: 18,
      speed: 210,
      damage: 16,
      arrows: 1,
      fireRate: 0.45,
      fireTimer: 0,
      pierce: 0,
      magnet: 82,
      lifeSteal: 0,
      explosion: 0,
      upgrades: [],
    },
  };
}

function startGame() {
  cancelAnimationFrame(animationId);
  state = newState();
  state.running = true;
  lastTime = performance.now();
  ui.start.classList.add("hidden");
  ui.levelUp.classList.add("hidden");
  ui.gameOver.classList.add("hidden");
  updateUi();
  animationId = requestAnimationFrame(loop);
}

function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;

  if (state.running && !state.paused) {
    update(dt);
  }

  draw();
  animationId = requestAnimationFrame(loop);
}

function update(dt) {
  state.elapsed += dt;
  updatePlayer(dt);
  spawnEnemies(dt);
  updateArrows(dt);
  updateEnemies(dt);
  updateGems(dt);
  updateEffects(dt);
  checkWin();
  updateUi();
}

function updatePlayer(dt) {
  const p = state.player;
  let dx = 0;
  let dy = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
  const len = Math.hypot(dx, dy) || 1;
  p.x = clamp(p.x + (dx / len) * p.speed * dt, p.radius, canvas.width - p.radius);
  p.y = clamp(p.y + (dy / len) * p.speed * dt, p.radius, canvas.height - p.radius);

  p.fireTimer -= dt;
  if (p.fireTimer <= 0) {
    shoot();
    p.fireTimer = p.fireRate;
  }
}

function shoot() {
  const p = state.player;
  const base = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  const spread = Math.min(0.72, 0.13 * (p.arrows - 1));
  for (let i = 0; i < p.arrows; i += 1) {
    const offset = p.arrows === 1 ? 0 : -spread / 2 + (spread * i) / (p.arrows - 1);
    const angle = base + offset;
    state.arrows.push({
      x: p.x + Math.cos(angle) * 18,
      y: p.y + Math.sin(angle) * 18,
      vx: Math.cos(angle) * 520,
      vy: Math.sin(angle) * 520,
      life: 1.45,
      damage: p.damage,
      pierce: p.pierce,
      hit: new Set(),
    });
  }
}

function spawnEnemies(dt) {
  state.spawnTimer -= dt;
  const pressure = Math.min(1.4, state.elapsed / 105);
  if (state.spawnTimer > 0) return;
  state.spawnTimer = Math.max(0.18, 0.78 - pressure * 0.37);
  const count = state.elapsed > 85 ? 3 : state.elapsed > 40 ? 2 : 1;
  for (let i = 0; i < count; i += 1) {
    addEnemy(false);
  }
  if (state.elapsed > 150 && !state.bossSpawned) {
    state.bossSpawned = true;
    addEnemy(true);
  }
}

function addEnemy(boss) {
  const side = Math.floor(Math.random() * 4);
  const margin = 26;
  const pos = [
    { x: -margin, y: Math.random() * canvas.height },
    { x: canvas.width + margin, y: Math.random() * canvas.height },
    { x: Math.random() * canvas.width, y: -margin },
    { x: Math.random() * canvas.width, y: canvas.height + margin },
  ][side];
  const scale = 1 + state.elapsed / 155;
  state.enemies.push({
    x: pos.x,
    y: pos.y,
    radius: boss ? 34 : 11 + Math.random() * 7,
    hp: boss ? 980 : 28 * scale,
    maxHp: boss ? 980 : 28 * scale,
    speed: boss ? 54 : 58 + Math.random() * 34 + state.elapsed * 0.09,
    damage: boss ? 22 : 9,
    touchTimer: 0,
    xp: boss ? 90 : 5 + Math.floor(scale * 2),
    boss,
  });
}

function updateArrows(dt) {
  for (const a of state.arrows) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.life -= dt;

    for (const e of state.enemies) {
      if (a.hit.has(e)) continue;
      if (distance(a, e) < e.radius + 6) {
        e.hp -= a.damage;
        a.hit.add(e);
        state.effects.push({ x: e.x, y: e.y, r: 4, life: 0.16, color: "#f2c14e" });
        if (a.pierce <= 0) {
          a.life = 0;
          break;
        }
        a.pierce -= 1;
      }
    }
  }
  state.arrows = state.arrows.filter((a) => a.life > 0 && a.x > -40 && a.x < canvas.width + 40 && a.y > -40 && a.y < canvas.height + 40);
}

function updateEnemies(dt) {
  const p = state.player;
  for (const e of state.enemies) {
    const angle = Math.atan2(p.y - e.y, p.x - e.x);
    e.x += Math.cos(angle) * e.speed * dt;
    e.y += Math.sin(angle) * e.speed * dt;
    e.touchTimer -= dt;

    if (distance(e, p) < e.radius + p.radius && e.touchTimer <= 0) {
      p.hp -= e.damage;
      e.touchTimer = 0.55;
      state.effects.push({ x: p.x, y: p.y, r: 18, life: 0.24, color: "#d95f59" });
      if (p.hp <= 0) endGame(false);
    }
  }

  const dead = state.enemies.filter((e) => e.hp <= 0);
  for (const e of dead) {
    state.kills += 1;
    dropGem(e.x, e.y, e.xp);
    p.hp = Math.min(p.maxHp, p.hp + p.lifeSteal);
    state.effects.push({ x: e.x, y: e.y, r: e.radius + 8, life: 0.28, color: e.boss ? "#57c4a7" : "#f2c14e" });
    if (p.explosion > 0) explode(e.x, e.y, 46 + p.explosion * 10, p.damage * (0.65 + p.explosion * 0.1));
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0);
}

function explode(x, y, radius, damage) {
  state.effects.push({ x, y, r: radius, life: 0.2, color: "#e8784f" });
  for (const e of state.enemies) {
    if (distance({ x, y }, e) < radius + e.radius) e.hp -= damage;
  }
}

function dropGem(x, y, value) {
  state.gems.push({
    x,
    y,
    value,
    radius: 5,
    wobble: Math.random() * Math.PI * 2,
  });
}

function updateGems(dt) {
  const p = state.player;
  for (const g of state.gems) {
    const d = distance(g, p);
    if (d < p.magnet) {
      const angle = Math.atan2(p.y - g.y, p.x - g.x);
      const speed = 180 + (1 - d / p.magnet) * 380;
      g.x += Math.cos(angle) * speed * dt;
      g.y += Math.sin(angle) * speed * dt;
    }
    if (d < p.radius + g.radius) {
      p.xp += g.value;
      g.collected = true;
      while (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level += 1;
        p.xpNext = Math.floor(p.xpNext * 1.28 + 7);
        openLevelUp();
      }
    }
  }
  state.gems = state.gems.filter((g) => !g.collected);
}

function updateEffects(dt) {
  for (const fx of state.effects) fx.life -= dt;
  state.effects = state.effects.filter((fx) => fx.life > 0);
}

function openLevelUp() {
  state.paused = true;
  ui.choices.innerHTML = "";
  const picks = shuffle(upgrades).slice(0, 3);
  for (const up of picks) {
    const button = document.createElement("button");
    button.className = "choice";
    button.type = "button";
    button.innerHTML = `<strong>${up.name}</strong><span>${up.desc}</span>`;
    button.addEventListener("click", () => {
      up.apply(state.player);
      state.player.upgrades.push(up.name);
      ui.levelUp.classList.add("hidden");
      state.paused = false;
      updateUi();
      lastTime = performance.now();
    });
    ui.choices.appendChild(button);
  }
  ui.levelUp.classList.remove("hidden");
}

function checkWin() {
  if (state.elapsed >= 180 && state.bossSpawned && !state.enemies.some((e) => e.boss)) {
    endGame(true);
  }
}

function endGame(won) {
  state.running = false;
  state.won = won;
  ui.endTitle.textContent = won ? "Clear!" : "Game Over";
  ui.endText.textContent = `${formatTime(state.elapsed)} 生存 / ${state.kills}体撃破 / レベル${state.player.level}`;
  ui.gameOver.classList.remove("hidden");
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawArena();
  drawGems();
  drawArrows();
  drawEnemies();
  drawPlayer();
  drawEffects();
}

function drawArena() {
  ctx.fillStyle = "#171c20";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(255,255,255,0.055)";
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function drawPlayer() {
  const p = state.player;
  const angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#57c4a7";
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f3f0e8";
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(5, -6);
  ctx.lineTo(5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawEnemies() {
  for (const e of state.enemies) {
    ctx.fillStyle = e.boss ? "#8b5cf6" : "#d95f59";
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 9, e.radius * 2, 4);
    ctx.fillStyle = e.boss ? "#57c4a7" : "#f2c14e";
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 9, e.radius * 2 * Math.max(0, e.hp / e.maxHp), 4);
  }
}

function drawArrows() {
  ctx.lineCap = "round";
  for (const a of state.arrows) {
    const angle = Math.atan2(a.vy, a.vx);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.strokeStyle = "#f2c14e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.fillStyle = "#f3f0e8";
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(6, -5);
    ctx.lineTo(6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawGems() {
  for (const g of state.gems) {
    ctx.fillStyle = "#57c4a7";
    ctx.beginPath();
    ctx.arc(g.x, g.y + Math.sin(performance.now() / 180 + g.wobble) * 2, g.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEffects() {
  for (const fx of state.effects) {
    ctx.globalAlpha = Math.max(0, fx.life * 4);
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, fx.r * (1.2 - fx.life), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function updateUi() {
  if (!state) return;
  const p = state.player;
  ui.level.textContent = p.level;
  ui.hp.textContent = `${Math.max(0, Math.ceil(p.hp))}/${p.maxHp}`;
  ui.time.textContent = formatTime(state.elapsed);
  ui.kills.textContent = state.kills;
  ui.xpFill.style.width = `${Math.min(100, (p.xp / p.xpNext) * 100)}%`;
  const recent = p.upgrades.length ? p.upgrades.slice(-5).join(" / ") : "強化なし";
  ui.build.textContent = `弓: ${p.arrows}本 / 威力${Math.round(p.damage)} / 貫通${p.pierce} / ${recent}`;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

window.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
});

window.addEventListener("keyup", (event) => keys.delete(event.code));

canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
  mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
});

canvas.addEventListener("touchmove", (event) => {
  const touch = event.touches[0];
  if (!touch) return;
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((touch.clientX - rect.left) / rect.width) * canvas.width;
  mouse.y = ((touch.clientY - rect.top) / rect.height) * canvas.height;
}, { passive: true });

ui.startButton.addEventListener("click", startGame);
ui.restartButton.addEventListener("click", startGame);

state = newState();
draw();
updateUi();
