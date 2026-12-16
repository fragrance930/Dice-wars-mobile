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

// 4대 고양이 왕국 세력 정의
const FACTIONS = [
  { id: 0, name: "치즈냥", fill: "#d97706", stroke: "#fde68a", catColor: "#fbbf24", earColor: "#92400e" },
  { id: 1, name: "깜냥", fill: "#dc2626", stroke: "#fca5a5", catColor: "#1f2937", earColor: "#f87171" },
  { id: 2, name: "풀숲냥", fill: "#15803d", stroke: "#86efac", catColor: "#ecfdf5", earColor: "#166534" },
  { id: 3, name: "보라냥", fill: "#7e22ce", stroke: "#d8b4fe", catColor: "#e9d5ff", earColor: "#581c87" }
];

const PIP_PATTERNS = {
  1: [[0, 0]],
  2: [[-0.25, -0.25], [0.25, 0.25]],
  3: [[-0.26, -0.26], [0, 0], [0.26, 0.26]],
  4: [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]],
  5: [[-0.26, -0.26], [0.26, -0.26], [0, 0], [-0.26, 0.26], [0.26, 0.26]],
  6: [[-0.25, -0.26], [0.25, -0.26], [-0.25, 0], [0.25, 0], [-0.25, 0.26], [0.25, 0.26]]
};

let tiles = [];
let selectedTileId = null;
let currentTurn = 0;
let isGameOver = false;
let isAnimating = false;
let soundEnabled = true;
let hexRadius = 28;
let offsetX = 0;
let offsetY = 0;

// 돌격하는 고양이 병사 파티클 & 깃발 꽂기 애니메이션 목록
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
      // 짧은 "냥!" 효과음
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
      // 점령 + 깃발 꽂기 팡파르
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
      dice: Math.floor(Math.random() * 3) + 2,
      flagScale: 1,
      x: 0,
      y: 0
    });
  });

  updateTurnUI();
  updateFactionUI();
  statusMsg.textContent = "🐾 주사위 2개 이상인 치즈냥 영토를 터치하세요";
  resizeCanvas();
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const maxHexW = rect.width / (COLS + 0.8);
  const hexRFromW = maxHexW / Math.sqrt(3);
  const hexRFromH = rect.height / (ROWS * 1.5 + 0.8);
  hexRadius = Math.min(hexRFromW, hexRFromH, 42);

  const hexW = Math.sqrt(3) * hexRadius;
  const hexH = 1.5 * hexRadius;
  const totalW = hexW * COLS + hexW * 0.5;
  const totalH = hexH * (ROWS - 1) + hexRadius * 2;

  offsetX = (rect.width - totalW) / 2 + hexW * 0.5;
  offsetY = (rect.height - totalH) / 2 + hexRadius;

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
  bvAtkBar.style.background = FACTIONS[atkOwner].fill;
  bvDefBar.style.width = `${100 - atkPct}%`;
  bvDefBar.style.background = FACTIONS[defOwner].fill;
}

// 주사위 합계만큼 작은 고양이 병사들이 돌격하는 애니메이션
async function animateCatCharge(attacker, defender, atkSum, defSum) {
  isAnimating = true;
  playTone("charge");

  const atkVisualCount = Math.min(atkSum, 16);
  const defVisualCount = Math.min(defSum, 12);

  catSoldiers = [];

  // 공격 측 고양이 병사 생성 (주사위 합계 수만큼 튀어나옴)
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
      delay: i * 0.03,
      progress: 0
    });
  }

  // 방어 측 고양이 병사도 영토 안에서 응전
  for (let i = 0; i < defVisualCount; i++) {
    const angle = (Math.PI * 2 * i) / Math.max(1, defVisualCount);
    catSoldiers.push({
      owner: defender.owner,
      startX: defender.x,
      startY: defender.y,
      targetX: defender.x + Math.cos(angle) * 11,
      targetY: defender.y + Math.sin(angle) * 11,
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

  // 충돌 솜방망이 먼지 파티클 생성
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

// 전투 실행 (고양이 돌격 -> 승패 판정 -> 승리 시 깃발 꽂기!)
async function resolveBattle(attacker, defender) {
  const atkOwner = attacker.owner;
  const defOwner = defender.owner;
  const atk = rollDice(attacker.dice);
  const def = rollDice(defender.dice);

  updateBattleVisual(atkOwner, atk.sum, defOwner, def.sum);
  statusMsg.textContent = `${FACTIONS[atkOwner].name} 고양이 ${atk.sum}마리 돌격! vs ${FACTIONS[defOwner].name} ${def.sum}마리`;

  await animateCatCharge(attacker, defender, atk.sum, def.sum);

  const won = atk.sum > def.sum;

  if (won) {
    const movingDice = attacker.dice - 1;
    attacker.dice = 1;
    defender.owner = atkOwner;
    defender.dice = movingDice;
    selectedTileId = null;

    // 깃발 꽂기 애니메이션 트리거!
    flagAnimations.push({
      tileId: defender.id,
      owner: atkOwner,
      progress: 0
    });

    playTone("win");
    statusMsg.textContent = `🚩 ${FACTIONS[atkOwner].name} 점령 성공! [${atk.rolls.join("+")}=${atk.sum}] vs [${def.rolls.join("+")}=${def.sum}]`;
  } else {
    attacker.dice = 1;
    selectedTileId = null;

    playTone("lose");
    statusMsg.textContent = `🛡️ ${FACTIONS[defOwner].name} 방어 성공! [${atk.rolls.join("+")}=${atk.sum}] vs [${def.rolls.join("+")}=${def.sum}]`;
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
    turnBadge.style.background = "#16a34a";
    statusMsg.textContent = "🚩 모든 영토에 치즈냥 왕국 깃발을 꽂았습니다!";
    endTurnBtn.textContent = "🐾 새 게임 시작";
    endTurnBtn.disabled = false;
    return true;
  }

  if (myCount === 0) {
    isGameOver = true;
    turnBadge.textContent = "패배...";
    turnBadge.style.background = "#dc2626";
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
  turnBadge.style.background = f.fill;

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

    chip.innerHTML = `<span class="faction-dot" style="background:${f.fill}"></span><span>${f.name} ${count}</span>`;
    factionListEl.appendChild(chip);
  });
}

// 작은 고양이 병사 그리기 (귀 2개 + 동그란 얼굴 + 눈)
function drawMiniCat(x, y, size, faction) {
  ctx.save();
  ctx.translate(x, y);

  // 왼쪽/오른쪽 뾰족 귀
  ctx.fillStyle = faction.earColor;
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

  // 고양이 얼굴
  ctx.fillStyle = faction.catColor;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#1c1917";
  ctx.stroke();

  // 눈 두 개
  ctx.fillStyle = faction.id === 1 ? "#fde047" : "#1c1917";
  ctx.beginPath();
  ctx.arc(-size * 0.3, -size * 0.05, size * 0.14, 0, Math.PI * 2);
  ctx.arc(size * 0.3, -size * 0.05, size * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// 영토 우측 상단에 왕국 깃발 그리기 (점령 직후 위에서 꽂히는 연출 포함)
function drawKingdomFlag(tile, animProgress = 1) {
  const f = FACTIONS[tile.owner];
  const dropOffset = (1 - animProgress) * -22;
  const scale = animProgress < 1 ? 0.8 + Math.sin(animProgress * Math.PI) * 0.45 : 1;

  const fx = tile.x + hexRadius * 0.44;
  const fy = tile.y - hexRadius * 0.36 + dropOffset;

  ctx.save();
  ctx.translate(fx, fy);
  ctx.scale(scale, scale);

  // 깃대
  ctx.strokeStyle = "#fef3c7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(0, -10);
  ctx.stroke();

  // 삼각 깃발 천
  ctx.fillStyle = f.stroke;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(11, -6);
  ctx.lineTo(0, -2);
  ctx.closePath();
  ctx.fill();

  // 깃발 꽂힐 때 바닥 파동 링
  if (animProgress < 1) {
    ctx.strokeStyle = `rgba(253, 224, 71, ${1 - animProgress})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 6, animProgress * 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawSingleDie(cx, cy, size, pips, bgColor = "#fffbeb", dotColor = "#451a03") {
  const half = size / 2;
  const r = Math.max(3, size * 0.2);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - half, cy - half, size, size, r);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "#f59e0b";
  ctx.stroke();

  const clampedPips = Math.max(1, Math.min(6, pips));
  const pattern = PIP_PATTERNS[clampedPips];
  const pipRadius = Math.max(1.5, size * 0.095);

  ctx.fillStyle = dotColor;
  for (const [ox, oy] of pattern) {
    ctx.beginPath();
    ctx.arc(cx + ox * size, cy + oy * size, pipRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTileDice(tile) {
  const count = tile.dice;
  const dieSize = Math.max(13, Math.min(hexRadius * 0.85, 25));

  if (count <= 6) {
    drawSingleDie(tile.x - 2, tile.y + 3, dieSize, count);
  } else {
    const subSize = dieSize * 0.76;
    drawSingleDie(tile.x - subSize * 0.42, tile.y + 1, subSize, 6, "#fffbeb", "#451a03");
    drawSingleDie(tile.x + subSize * 0.22, tile.y + 5, subSize, count - 6, "#fef08a", "#78350f");

    ctx.save();
    ctx.fillStyle = "#451a03";
    ctx.beginPath();
    ctx.arc(tile.x - dieSize * 0.48, tile.y - dieSize * 0.35, Math.max(6.5, dieSize * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#fde047";
    ctx.font = `bold ${Math.max(9, Math.round(dieSize * 0.4))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(count, tile.x - dieSize * 0.48, tile.y - dieSize * 0.34);
    ctx.restore();
  }
}

function drawHex(tile, isSelected, isTargetable) {
  const f = FACTIONS[tile.owner];
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = tile.x + (hexRadius - 2) * Math.cos(angle);
    const py = tile.y + (hexRadius - 2) * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  ctx.fillStyle = f.fill;
  ctx.fill();

  ctx.save();
  if (isSelected) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#fde047";
  } else if (isTargetable) {
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#ffffff";
  } else {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = f.stroke;
  }
  ctx.stroke();
  ctx.restore();

  drawTileDice(tile);

  // 깃발 애니메이션 상태 확인 후 그리기
  const activeFlag = flagAnimations.find((fa) => fa.tileId === tile.id);
  drawKingdomFlag(tile, activeFlag ? activeFlag.progress : 1);
}

// 메인 애니메이션 렌더링 루프 (60fps)
function renderLoop() {
  const rect = canvas.parentElement.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);

  const selected = tiles.find((t) => t.id === selectedTileId);

  // 깃발 꽂기 애니메이션 진행 업데이트
  for (let i = flagAnimations.length - 1; i >= 0; i--) {
    flagAnimations[i].progress += 0.045;
    if (flagAnimations[i].progress >= 1) {
      flagAnimations.splice(i, 1);
    }
  }

  // 타일 그리기
  tiles.forEach((tile) => {
    const isSelected = selected && tile.id === selected.id;
    const isTargetable =
      currentTurn === 0 &&
      !isAnimating &&
      selected &&
      tile.owner !== selected.owner &&
      isAdjacent(selected, tile);
    drawHex(tile, isSelected, isTargetable);
  });

  // 돌격하는 작은 고양이 병사들 그리기 (포물선 점프 포함)
  for (const cat of catSoldiers) {
    if (cat.progress <= 0) continue;
    const t = cat.progress;
    const curX = cat.startX + (cat.targetX - cat.startX) * t;
    const jumpHeight = Math.sin(t * Math.PI * 2) * 7;
    const curY = cat.startY + (cat.targetY - cat.startY) * t - Math.abs(jumpHeight);
    drawMiniCat(curX, curY, Math.max(6, hexRadius * 0.24), FACTIONS[cat.owner]);
  }

  // 충돌 솜방망이 먼지 그리기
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

canvas.addEventListener("pointerdown", (e) => {
  if (currentTurn !== 0 || isGameOver || isAnimating) return;

  const rect = canvas.getBoundingClientRect();
  const tapX = e.clientX - rect.left;
  const tapY = e.clientY - rect.top;

  let tapped = null;
  let minDist = hexRadius * 0.92;
  for (const t of tiles) {
    const dist = Math.hypot(tapX - t.x, tapY - t.y);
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
      statusMsg.textContent = "주사위가 1개인 영토는 출격할 수 없습니다";
    } else {
      selectedTileId = tapped.id;
      playTone("meow");
      statusMsg.textContent = `냥! 주사위 ${tapped.dice}개 선택 → 흰색 점선 적 영토 터치!`;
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
