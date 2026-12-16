const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const statusMsg = document.getElementById("status-msg");
const factionListEl = document.getElementById("faction-list");
const turnBadge = document.getElementById("turn-badge");
const endTurnBtn = document.getElementById("end-turn-btn");
const soundBtn = document.getElementById("sound-btn");

const supplyStrip = document.getElementById("supply-strip");
const supplyLabel = document.getElementById("supply-label");
const supplyDiceRow = document.getElementById("supply-dice-row");

const battleVisual = document.getElementById("battle-visual");
const bvAtkName = document.getElementById("bv-atk-name");
const bvAtkSum = document.getElementById("bv-atk-sum");
const bvDefName = document.getElementById("bv-def-name");
const bvDefSum = document.getElementById("bv-def-sum");
const bvAtkBar = document.getElementById("bv-atk-bar");
const bvDefBar = document.getElementById("bv-def-bar");

const COLS = 6;
const ROWS = 8;
const MAX_DICE = 8;
const PLAYER_COUNT = 4;
const ISO_TILT = 0.76; // 쿼터뷰 기울기 비율

// 명확하게 구분되는 4대 고양이 왕국 컬러 팔레트
const FACTIONS = [
  {
    id: 0,
    name: "치즈냥",
    top: "#f59e0b",
    side: "#92400e",
    stroke: "#fef08a",
    catBody: "#fbbf24",
    catEar: "#78350f",
    flag: "#fef08a"
  },
  {
    id: 1,
    name: "루비냥",
    top: "#ef4444",
    side: "#7f1d1d",
    stroke: "#fecaca",
    catBody: "#f87171",
    catEar: "#7f1d1d",
    flag: "#fecaca"
  },
  {
    id: 2,
    name: "에메랄드냥",
    top: "#10b981",
    side: "#064e3b",
    stroke: "#a7f3d0",
    catBody: "#34d399",
    catEar: "#064e3b",
    flag: "#a7f3d0"
  },
  {
    id: 3,
    name: "코발트냥",
    top: "#6366f1",
    side: "#312e81",
    stroke: "#c7d2fe",
    catBody: "#818cf8",
    catEar: "#312e81",
    flag: "#c7d2fe"
  }
];

let tiles = [];
let selectedTileId = null;
let currentTurn = 0;
let isGameOver = false;
let isAnimating = false;
let soundEnabled = true;
let hexRadius = 30;
let offsetX = 0;
let offsetY = 0;

let catSoldiers = [];
let flagAnimations = [];
let dustParticles = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let audioCtx = null;
function playTone(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "meow") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === "charge") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.linearRampToValueAtTime(580, now + 0.22);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (type === "win") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.08);
      osc.frequency.setValueAtTime(784, now + 0.16);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (type === "lose") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(130, now + 0.2);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === "supply") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(460, now);
      osc.frequency.setValueAtTime(640, now + 0.05);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  } catch (e) {}
}

soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? "🔊" : "🔇";
});

// 1. 맵 초기화
function initMap() {
  tiles = [];
  selectedTileId = null;
  catSoldiers = [];
  flagAnimations = [];
  dustParticles = [];
  currentTurn = 0;
  isGameOver = false;
  isAnimating = false;
  battleVisual.classList.add("hidden");
  supplyStrip.classList.add("hidden");

  const coords = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if ((r === 0 || r === ROWS - 1) && (c === 0 || c === COLS - 1)) continue;
      coords.push({ r, c });
    }
  }

  const owners = [];
  coords.forEach((_, idx) => owners.push(idx % PLAYER_COUNT));
  for (let i = owners.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [owners[i], owners[j]] = [owners[j], owners[i]];
  }

  coords.forEach((pos, idx) => {
    tiles.push({
      id: idx,
      r: pos.r,
      c: pos.c,
      owner: owners[idx],
      dice: Math.floor(Math.random() * 4) + 1, // 1~4층 시작
      x: 0,
      y: 0
    });
  });

  updateTurnUI();
  updateFactionUI();
  statusMsg.textContent = "🐾 주사위 2층 이상인 치즈냥 영토를 터치하세요";
  resizeCanvas();
}

// 2. 쿼터뷰 시점 좌표 계산 (Y축 압축 + 위쪽 타워 공간 확보)
function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const maxHexW = rect.width / (COLS + 0.7);
  const hexRFromW = maxHexW / Math.sqrt(3);
  const hexRFromH = (rect.height - 28) / ((ROWS * 1.5 + 1.2) * ISO_TILT);
  hexRadius = Math.min(hexRFromW, hexRFromH, 44);

  const hexW = Math.sqrt(3) * hexRadius;
  const hexH = 1.5 * hexRadius * ISO_TILT;
  const totalW = hexW * COLS + hexW * 0.5;
  const totalH = hexH * (ROWS - 1) + hexRadius * 2 * ISO_TILT;

  offsetX = (rect.width - totalW) / 2 + hexW * 0.5;
  offsetY = (rect.height - totalH) / 2 + hexRadius * ISO_TILT + 14;

  tiles.forEach((t) => {
    const rowShift = t.r % 2 === 1 ? hexW * 0.5 : 0;
    t.x = offsetX + t.c * hexW + rowShift;
    t.y = offsetY + t.r * hexH;
  });
}

function isAdjacent(a, b) {
  if (!a || !b || a.id === b.id) return false;
  const dr = b.r - a.r;
  const dc = b.c - a.c;
  if (Math.abs(dr) > 1) return false;
  if (dr === 0) return Math.abs(dc) === 1;
  return a.r % 2 === 0 ? dc === -1 || dc === 0 : dc === 0 || dc === 1;
}

function getLargestConnectedCount(owner) {
  const owned = tiles.filter((t) => t.owner === owner);
  if (owned.length === 0) return 0;

  const visited = new Set();
  let maxSize = 0;

  for (const start of owned) {
    if (visited.has(start.id)) continue;
    let size = 0;
    const queue = [start];
    visited.add(start.id);

    while (queue.length > 0) {
      const curr = queue.shift();
      size++;
      for (const next of owned) {
        if (!visited.has(next.id) && isAdjacent(curr, next)) {
          visited.add(next.id);
          queue.push(next);
        }
      }
    }
    if (size > maxSize) maxSize = size;
  }
  return maxSize;
}

async function reinforceWithStrip(owner) {
  const bonus = getLargestConnectedCount(owner);
  const candidates = tiles.filter((t) => t.owner === owner && t.dice < MAX_DICE);
  const actualCount = Math.min(bonus, candidates.length);

  supplyStrip.classList.remove("hidden");
  supplyLabel.textContent = `🐟 ${FACTIONS[owner].name} 보급 +${actualCount}`;
  supplyLabel.style.color = FACTIONS[owner].stroke;
  supplyDiceRow.innerHTML = "";

  if (actualCount === 0) {
    await sleep(250);
    return 0;
  }

  const dieElements = [];
  for (let i = 0; i < actualCount; i++) {
    const face = Math.floor(Math.random() * 6) + 1;
    const el = document.createElement("span");
    el.className = "mini-die";
    el.textContent = face;
    supplyDiceRow.appendChild(el);
    dieElements.push(el);
  }

  playTone("supply");
  await sleep(300);

  let added = 0;
  for (let i = 0; i < actualCount; i++) {
    const validTargets = tiles.filter((t) => t.owner === owner && t.dice < MAX_DICE);
    if (validTargets.length === 0) break;

    const pick = validTargets[Math.floor(Math.random() * validTargets.length)];
    pick.dice++;
    added++;

    dieElements[i].classList.add("used");
    playTone("supply");
    await sleep(80);
  }

  return added;
}

function rollDice(count) {
  const rolls = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Math.floor(Math.random() * 6) + 1);
  }
  return { rolls, sum: rolls.reduce((a, b) => a + b, 0) };
}

function updateBattleVisual(atkOwner, atkSum, defOwner, defSum) {
  supplyStrip.classList.add("hidden");
  battleVisual.classList.remove("hidden");
  bvAtkName.textContent = FACTIONS[atkOwner].name;
  bvAtkName.style.color = FACTIONS[atkOwner].stroke;
  bvAtkSum.textContent = atkSum;

  bvDefName.textContent = FACTIONS[defOwner].name;
  bvDefName.style.color = FACTIONS[defOwner].stroke;
  bvDefSum.textContent = defSum;

  const total = atkSum + defSum || 1;
  const atkPct = Math.round((atkSum / total) * 100);
  bvAtkBar.style.width = `${atkPct}%`;
  bvAtkBar.style.background = FACTIONS[atkOwner].top;
  bvDefBar.style.width = `${100 - atkPct}%`;
  bvDefBar.style.background = FACTIONS[defOwner].top;
}

async function animateCatCharge(attacker, defender, atkSum, defSum) {
  isAnimating = true;
  playTone("charge");

  const atkVisualCount = Math.min(atkSum, 16);
  const defVisualCount = Math.min(defSum, 12);

  catSoldiers = [];

  for (let i = 0; i < atkVisualCount; i++) {
    const spreadAngle = ((i / Math.max(1, atkVisualCount - 1)) - 0.5) * 1.1;
    const baseAngle = Math.atan2(defender.y - attacker.y, defender.x - attacker.x);
    const offsetDist = 6 + (i % 3) * 4;
    catSoldiers.push({
      owner: attacker.owner,
      startX: attacker.x + Math.cos(baseAngle + Math.PI / 2) * spreadAngle * 18,
      startY: attacker.y + Math.sin(baseAngle + Math.PI / 2) * spreadAngle * 18,
      targetX: defender.x + Math.cos(baseAngle + spreadAngle) * offsetDist,
      targetY: defender.y + Math.sin(baseAngle + spreadAngle) * offsetDist,
      delay: i * 0.028,
      progress: 0
    });
  }

  for (let i = 0; i < defVisualCount; i++) {
    const angle = (Math.PI * 2 * i) / Math.max(1, defVisualCount);
    catSoldiers.push({
      owner: defender.owner,
      startX: defender.x,
      startY: defender.y,
      targetX: defender.x + Math.cos(angle) * 10,
      targetY: defender.y + Math.sin(angle) * 10,
      delay: i * 0.025,
      progress: 0
    });
  }

  const duration = 560;
  const startTime = performance.now();

  await new Promise((resolve) => {
    function step(now) {
      const elapsed = (now - startTime) / 1000;
      let allDone = true;

      for (const cat of catSoldiers) {
        const localT = Math.max(0, (elapsed - cat.delay) / 0.34);
        cat.progress = Math.min(1, localT);
        if (cat.progress < 1) allDone = false;
      }

      if (now - startTime < duration && !allDone) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    }
    requestAnimationFrame(step);
  });

  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8;
    dustParticles.push({
      x: defender.x,
      y: defender.y,
      vx: Math.cos(ang) * 1.4,
      vy: Math.sin(ang) * 1.4,
      life: 1.0
    });
  }

  await sleep(160);
  catSoldiers = [];
  isAnimating = false;
}

async function resolveBattle(attacker, defender) {
  const atkOwner = attacker.owner;
  const defOwner = defender.owner;
  const atk = rollDice(attacker.dice);
  const def = rollDice(defender.dice);

  updateBattleVisual(atkOwner, atk.sum, defOwner, def.sum);
  statusMsg.textContent = `${FACTIONS[atkOwner].name} ${atk.sum}마리 돌격! vs ${FACTIONS[defOwner].name} ${def.sum}마리`;

  await animateCatCharge(attacker, defender, atk.sum, def.sum);

  const won = atk.sum > def.sum;

  if (won) {
    const movingDice = attacker.dice - 1;
    attacker.dice = 1;
    defender.owner = atkOwner;
    defender.dice = movingDice;
    selectedTileId = null;

    flagAnimations.push({
      tileId: defender.id,
      owner: atkOwner,
      progress: 0
    });

    playTone("win");
    statusMsg.textContent = `🚩 ${FACTIONS[atkOwner].name} 점령! [${atk.rolls.join("+")}=${atk.sum}] vs [${def.rolls.join("+")}=${def.sum}]`;
  } else {
    attacker.dice = 1;
    selectedTileId = null;

    playTone("lose");
    statusMsg.textContent = `🛡️ ${FACTIONS[defOwner].name} 방어! [${atk.rolls.join("+")}=${atk.sum}] vs [${def.rolls.join("+")}=${def.sum}]`;
  }

  updateFactionUI();
  checkGameOver();
}

function checkGameOver() {
  const myCount = tiles.filter((t) => t.owner === 0).length;
  const enemyCount = tiles.filter((t) => t.owner !== 0).length;

  if (enemyCount === 0) {
    isGameOver = true;
    turnBadge.textContent = "👑 고양이 대왕!";
    turnBadge.style.background = "#10b981";
    statusMsg.textContent = "🚩 모든 영토에 치즈냥 왕국 깃발을 꽂았습니다!";
    endTurnBtn.textContent = "🐾 새 게임 시작";
    endTurnBtn.disabled = false;
    return true;
  }

  if (myCount === 0) {
    isGameOver = true;
    turnBadge.textContent = "패배...";
    turnBadge.style.background = "#ef4444";
    statusMsg.textContent = "치즈냥 왕국이 모든 영토를 잃었습니다. 다시 도전하세요!";
    endTurnBtn.textContent = "🐾 새 게임 시작";
    endTurnBtn.disabled = false;
    return true;
  }

  return false;
}

async function runAllAITurns() {
  selectedTileId = null;
  battleVisual.classList.add("hidden");
  endTurnBtn.disabled = true;

  statusMsg.textContent = "🐟 치즈냥 왕국 간식 보급 중...";
  const myAdded = await reinforceWithStrip(0);
  statusMsg.textContent = `치즈냥 보급 +${myAdded}개 완료!`;
  await sleep(350);

  for (let aiId = 1; aiId < PLAYER_COUNT; aiId++) {
    if (isGameOver) return;
    const aiTiles = tiles.filter((t) => t.owner === aiId);
    if (aiTiles.length === 0) continue;

    currentTurn = aiId;
    updateTurnUI();
    updateFactionUI();
    statusMsg.textContent = `🐾 ${FACTIONS[aiId].name} 왕국 진격 중...`;
    await sleep(300);

    while (!isGameOver) {
      const candidates = [];
      for (const src of tiles) {
        if (src.owner !== aiId || src.dice < 2) continue;
        for (const dst of tiles) {
          if (dst.owner !== aiId && isAdjacent(src, dst) && src.dice >= dst.dice) {
            candidates.push({ src, dst, diff: src.dice - dst.dice });
          }
        }
      }
      if (candidates.length === 0) break;

      candidates.sort((a, b) => b.diff - a.diff);
      const best = candidates[0];
      await resolveBattle(best.src, best.dst);
      if (isGameOver) return;
      await sleep(220);
    }

    await reinforceWithStrip(aiId);
    await sleep(200);
  }

  if (isGameOver) return;

  currentTurn = 0;
  updateTurnUI();
  updateFactionUI();
  statusMsg.textContent = "🐾 치즈냥 왕국 턴! 공격할 영토를 선택하세요";
}

function updateTurnUI() {
  if (isGameOver) return;
  const f = FACTIONS[currentTurn];
  turnBadge.textContent = currentTurn === 0 ? "🐾 내 턴" : `${f.name} 턴`;
  turnBadge.style.background = f.top;

  if (currentTurn === 0) {
    endTurnBtn.textContent = "🐾 턴 종료 (간식 보급)";
    endTurnBtn.disabled = false;
  } else {
    endTurnBtn.textContent = "다른 고양이 왕국 행동 중...";
    endTurnBtn.disabled = true;
  }
}

function updateFactionUI() {
  factionListEl.innerHTML = "";
  FACTIONS.forEach((f) => {
    const count = tiles.filter((t) => t.owner === f.id).length;
    const chip = document.createElement("div");
    chip.className = "faction-chip";
    if (currentTurn === f.id && !isGameOver) chip.classList.add("active");
    if (count === 0) chip.classList.add("eliminated");

    chip.innerHTML = `<span class="faction-dot" style="background:${f.top}"></span><span>${f.name} ${count}</span>`;
    factionListEl.appendChild(chip);
  });
}

// 입체 주사위 블록 1개 그리기 (쿼터뷰 3면: 윗면, 앞면, 옆면)
function drawIsoDieCube(cx, cy, w, h, d, isTopOfStack) {
  ctx.save();

  // 1. 윗면 (밝은 크림색)
  ctx.beginPath();
  ctx.moveTo(cx, cy - d);
  ctx.lineTo(cx + w * 0.5, cy);
  ctx.lineTo(cx, cy + d);
  ctx.lineTo(cx - w * 0.5, cy);
  ctx.closePath();
  ctx.fillStyle = "#fffbeb";
  ctx.fill();
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // 2. 왼쪽 앞면
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.5, cy);
  ctx.lineTo(cx, cy + d);
  ctx.lineTo(cx, cy + d + h);
  ctx.lineTo(cx - w * 0.5, cy + h);
  ctx.closePath();
  ctx.fillStyle = "#fef3c7";
  ctx.fill();
  ctx.stroke();

  // 3. 오른쪽 옆면 (그림자)
  ctx.beginPath();
  ctx.moveTo(cx, cy + d);
  ctx.lineTo(cx + w * 0.5, cy);
  ctx.lineTo(cx + w * 0.5, cy + h);
  ctx.lineTo(cx, cy + d + h);
  ctx.closePath();
  ctx.fillStyle = "#fde68a";
  ctx.fill();
  ctx.stroke();

  // 맨 위층 주사위 윗면에는 주사위 눈(점) 찍기
  if (isTopOfStack) {
    ctx.fillStyle = "#92400e";
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.3, w * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// 2줄 × 최대 4층 높이 타워 형태로 주사위 개수 표현 (1~8개)
function drawDiceTower(tile) {
  const count = tile.dice;
  const cubeW = Math.max(10, hexRadius * 0.44);
  const cubeD = cubeW * 0.36; // 윗면 다이아몬드 세로 반경
  const cubeH = Math.max(5.5, hexRadius * 0.24); // 주사위 1층 높이

  // 1~4층: 왼쪽 기둥(col 0), 5~8층: 오른쪽 기둥(col 1)
  const col0Count = Math.min(4, count);
  const col1Count = Math.max(0, count - 4);

  const baseY = tile.y + hexRadius * 0.24;
  const col0X = tile.x - cubeW * 0.44;
  const col1X = tile.x + cubeW * 0.44;

  // 왼쪽 기둥 (1~4층 아래에서 위로 쌓기)
  for (let floor = 0; floor < col0Count; floor++) {
    const cy = baseY - floor * cubeH;
    const isTop = floor === col0Count - 1;
    drawIsoDieCube(col0X, cy, cubeW, cubeH, cubeD, isTop);
  }

  // 오른쪽 기둥 (5~8층 아래에서 위로 쌓기)
  for (let floor = 0; floor < col1Count; floor++) {
    const cy = baseY - floor * cubeH;
    const isTop = floor === col1Count - 1;
    drawIsoDieCube(col1X, cy, cubeW, cubeH, cubeD, isTop);
  }
}

function drawMiniCat(x, y, size, faction) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = faction.catEar;
  ctx.beginPath();
  ctx.moveTo(-size * 0.85, -size * 0.25);
  ctx.lineTo(-size * 0.55, -size * 1.15);
  ctx.lineTo(-size * 0.1, -size * 0.65);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size * 0.85, -size * 0.25);
  ctx.lineTo(size * 0.55, -size * 1.15);
  ctx.lineTo(size * 0.1, -size * 0.65);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = faction.catBody;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#1c1917";
  ctx.stroke();

  ctx.fillStyle = "#1c1917";
  ctx.beginPath();
  ctx.arc(-size * 0.3, -size * 0.05, size * 0.14, 0, Math.PI * 2);
  ctx.arc(size * 0.3, -size * 0.05, size * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawKingdomFlag(tile, animProgress = 1) {
  const f = FACTIONS[tile.owner];
  const dropOffset = (1 - animProgress) * -22;
  const scale = animProgress < 1 ? 0.8 + Math.sin(animProgress * Math.PI) * 0.45 : 1;

  const fx = tile.x + hexRadius * 0.48;
  const fy = tile.y - hexRadius * 0.24 * ISO_TILT + dropOffset;

  ctx.save();
  ctx.translate(fx, fy);
  ctx.scale(scale, scale);

  ctx.strokeStyle = "#fef3c7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(0, -10);
  ctx.stroke();

  ctx.fillStyle = f.flag;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(11, -6);
  ctx.lineTo(0, -2);
  ctx.closePath();
  ctx.fill();

  if (animProgress < 1) {
    ctx.strokeStyle = `rgba(253, 224, 71, ${1 - animProgress})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 6, animProgress * 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// 쿼터뷰 입체 육각형 타일 그리기 (윗면 + 입체 두께)
function drawIsoHex(tile, isSelected, isTargetable) {
  const f = FACTIONS[tile.owner];
  const r = hexRadius - 1.5;
  const depth = Math.max(5, hexRadius * 0.22); // 입체 받침 두께

  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({
      x: tile.x + r * Math.cos(angle),
      y: tile.y + r * Math.sin(angle) * ISO_TILT
    });
  }

  // 1. 아래쪽 입체 받침 두께 (어두운 옆면)
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[2].x, pts[2].y + depth);
  ctx.lineTo(pts[1].x, pts[1].y + depth);
  ctx.lineTo(pts[0].x, pts[0].y + depth);
  ctx.closePath();
  ctx.fillStyle = f.side;
  ctx.fill();

  // 2. 육각형 윗면
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();

  ctx.fillStyle = f.top;
  ctx.fill();

  // 3. 테두리 강조
  ctx.save();
  if (isSelected) {
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#fef08a";
  } else if (isTargetable) {
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#ffffff";
  } else {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = f.stroke;
  }
  ctx.stroke();
  ctx.restore();
}

// 60fps 렌더링 루프 (위쪽 행부터 아래쪽 행 순으로 그려 3D 원근 겹침 처리)
function renderLoop() {
  const rect = canvas.parentElement.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);

  const selected = tiles.find((t) => t.id === selectedTileId);

  for (let i = flagAnimations.length - 1; i >= 0; i--) {
    flagAnimations[i].progress += 0.045;
    if (flagAnimations[i].progress >= 1) {
      flagAnimations.splice(i, 1);
    }
  }

  // 1단계: 모든 타일 바닥면 먼저 그리기
  tiles.forEach((tile) => {
    const isSelected = selected && tile.id === selected.id;
    const isTargetable =
      currentTurn === 0 &&
      !isAnimating &&
      selected &&
      tile.owner !== selected.owner &&
      isAdjacent(selected, tile);
    drawIsoHex(tile, isSelected, isTargetable);
  });

  // 2단계: 위쪽(r 작은) 타일부터 아래쪽 타일 순으로 주사위 타워와 깃발 그리기 (겹침 자연스럽게)
  const sortedTiles = [...tiles].sort((a, b) => a.r - b.r);
  sortedTiles.forEach((tile) => {
    drawDiceTower(tile);
    const activeFlag = flagAnimations.find((fa) => fa.tileId === tile.id);
    drawKingdomFlag(tile, activeFlag ? activeFlag.progress : 1);
  });

  // 3단계: 돌격하는 작은 고양이 병사들
  for (const cat of catSoldiers) {
    if (cat.progress <= 0) continue;
    const t = cat.progress;
    const curX = cat.startX + (cat.targetX - cat.startX) * t;
    const jumpHeight = Math.sin(t * Math.PI * 2) * 8;
    const curY = cat.startY + (cat.targetY - cat.startY) * t - Math.abs(jumpHeight);
    drawMiniCat(curX, curY, Math.max(6, hexRadius * 0.24), FACTIONS[cat.owner]);
  }

  // 4단계: 충돌 솜방망이 먼지
  for (let i = dustParticles.length - 1; i >= 0; i--) {
    const p = dustParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.05;
    if (p.life <= 0) {
      dustParticles.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.fillStyle = `rgba(254, 243, 199, ${p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4 * p.life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  requestAnimationFrame(renderLoop);
}

// 쿼터뷰 타원 거리를 보정한 터치 판정
canvas.addEventListener("pointerdown", (e) => {
  if (currentTurn !== 0 || isGameOver || isAnimating) return;

  const rect = canvas.getBoundingClientRect();
  const tapX = e.clientX - rect.left;
  const tapY = e.clientY - rect.top;

  let tapped = null;
  let minDist = hexRadius * 0.94;
  for (const t of tiles) {
    const dx = tapX - t.x;
    const dy = (tapY - t.y) / ISO_TILT;
    const dist = Math.hypot(dx, dy);
    if (dist < minDist) {
      minDist = dist;
      tapped = t;
    }
  }

  if (!tapped) {
    selectedTileId = null;
    return;
  }

  const currentSelected = tiles.find((t) => t.id === selectedTileId);

  if (
    currentSelected &&
    tapped.owner !== 0 &&
    isAdjacent(currentSelected, tapped)
  ) {
    resolveBattle(currentSelected, tapped);
    return;
  }

  if (tapped.owner === 0) {
    if (tapped.dice < 2) {
      selectedTileId = null;
      statusMsg.textContent = "주사위가 1층인 영토는 출격할 수 없습니다";
    } else {
      selectedTileId = tapped.id;
      playTone("meow");
      statusMsg.textContent = `냥! 주사위 ${tapped.dice}층 선택 → 흰색 점선 적 영토 터치!`;
    }
  } else {
    selectedTileId = null;
    statusMsg.textContent = `${FACTIONS[tapped.owner].name} 영토입니다. 치즈냥 영토를 먼저 누르세요`;
  }
});

endTurnBtn.addEventListener("click", () => {
  if (isGameOver) {
    initMap();
    return;
  }
  if (currentTurn !== 0 || isAnimating) return;
  runAllAITurns();
});

window.addEventListener("resize", resizeCanvas);
initMap();
requestAnimationFrame(renderLoop);
