"use strict";

// ============================================================
// ピースの定義
// 12×12座標系を元にしたストマキオン形状。
// 公開されている12×12作図説明に寄せた14個の多角形であり、
// 完成判定用の「正解位置」ではありません。
// ============================================================

const BOARD_UNITS = 12;
const UNIT_SIZE = 30;
const BOARD = {
  x: 340,
  y: 70,
  width: BOARD_UNITS * UNIT_SIZE,
  height: BOARD_UNITS * UNIT_SIZE,
  unit: UNIT_SIZE,
  points: [],
  area: BOARD_UNITS * BOARD_UNITS * UNIT_SIZE * UNIT_SIZE,
};

const TAP_DISTANCE = 9;
const EPSILON = 0.5;
const SNAP_SIZE = UNIT_SIZE / 2;
const SNAP_MARGIN = 120;
const EDGE_SNAP_DISTANCE = 10;
const OVERLAP_BOARD_MARGIN = 36;
const GHOST_DURATION = 1800;

const piecePolygons = [
  { id: "piece-1", points: [[3, 3], [0, 12], [0, 0]] },
  { id: "piece-2", points: [[6, 0], [4, 4], [3, 3], [0, 0]] },
  { id: "piece-3", points: [[6, 0], [6, 6], [4, 4]] },
  { id: "piece-4", points: [[6, 0], [12, 0], [12, 4], [9, 6]] },
  { id: "piece-5", points: [[9, 6], [8, 8], [6, 6], [6, 0]] },
  { id: "piece-6", points: [[3, 3], [4, 4], [3, 6], [2, 8], [0, 12]] },
  { id: "piece-7", points: [[6, 6], [6, 12], [3, 12], [3, 6], [4, 4]] },
  { id: "piece-8", points: [[9, 6], [12, 4], [12, 6]] },
  { id: "piece-9", points: [[2, 8], [3, 6], [3, 12]] },
  { id: "piece-10", points: [[8, 8], [6, 12], [6, 6]] },
  { id: "piece-11", points: [[8, 8], [9, 6], [12, 12]] },
  { id: "piece-12", points: [[12, 6], [12, 12], [9, 6]] },
  { id: "piece-13", points: [[2, 8], [3, 12], [0, 12]] },
  { id: "piece-14", points: [[8, 8], [12, 12], [6, 12]] },
];

const initialPositions = [
  { x: 20, y: 58 },
  { x: 340, y: 500 },
  { x: 270, y: 470 },
  { x: 740, y: 58 },
  { x: 945, y: 30 },
  { x: 145, y: 58 },
  { x: 760, y: 270 },
  { x: 20, y: 535 },
  { x: 285, y: 58 },
  { x: 735, y: 535 },
  { x: 875, y: 286 },
  { x: 830, y: 535 },
  { x: 145, y: 350 },
  { x: 540, y: 500 },
];

const startRotationOptions = [
  [0, 180],
  [0, 180],
  [0, 180],
  [0, 90, 180, 270],
  [0, 180],
  [0, 180],
  [0, 180],
  [0, 90, 180, 270],
  [0, 180],
  [0, 180],
  [0, 180],
  [0, 180],
  [0, 90, 180, 270],
  [0, 90, 180, 270],
];

const svg = document.querySelector("#puzzleSvg");
const piecesLayer = document.querySelector("#piecesLayer");
const boardBack = document.querySelector("#boardBack");
const boardFrame = document.querySelector("#boardFrame");
const statusMessage = document.querySelector("#statusMessage");
const hintButton = document.querySelector("#hintButton");
const flipButton = document.querySelector("#flipButton");
const resetButton = document.querySelector("#resetButton");
const hintLayer = document.querySelector("#hintLayer");
const clearOverlay = document.querySelector("#clearOverlay");
const clearTime = document.querySelector("#clearTime");
const playAgainButton = document.querySelector("#playAgainButton");

const pieces = piecePolygons.map(createPiece);
const pieceTotalArea = pieces.reduce((sum, piece) => sum + polygonArea(piece.localPoints), 0);
// sampleSolution はヒント用の配置例です。完成判定には使いません。
let sampleSolution = [];

let selectedPiece = null;
let dragState = null;
let currentStartState = [];
let startTime = null;
let hasCleared = false;

setupBoard();
sampleSolution = buildSampleSolution();
renderAllPieces();
bindControls();
newGame();

// ============================================================
// 初期化と描画
// ============================================================

function createPiece(definition, index) {
  const minX = Math.min(...definition.points.map((point) => point[0]));
  const minY = Math.min(...definition.points.map((point) => point[1]));
  const localPoints = definition.points.map(([x, y]) => ({
    x: (x - minX) * UNIT_SIZE,
    y: (y - minY) * UNIT_SIZE,
  }));

  const maxX = Math.max(...localPoints.map((point) => point.x));
  const maxY = Math.max(...localPoints.map((point) => point.y));
  const initial = initialPositions[index];

  return {
    id: definition.id,
    localPoints,
    width: maxX,
    height: maxY,
    center: { x: maxX / 2, y: maxY / 2 },
    origin: { x: minX, y: minY },
    x: initial.x,
    y: initial.y,
    rotation: 0,
    flipped: false,
    element: null,
  };
}

function newGame() {
  currentStartState = createRandomStartState();
  hasCleared = false;
  startTime = null;
  clearOverlay.hidden = true;
  applyStartState(currentStartState);
  setStatus("ピースを選んで動かしてください。");
}

function createRandomStartState() {
  return pieces.map((piece, index) => ({
    id: piece.id,
    x: initialPositions[index].x,
    y: initialPositions[index].y,
    rotation: pickRandom(startRotationOptions[index]),
    flipped: false,
  }));
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function applyStartState(startState) {
  startState.forEach((state, index) => {
    const piece = pieces[index];
    piece.x = state.x;
    piece.y = state.y;
    piece.rotation = state.rotation;
    piece.flipped = state.flipped;
  });
  selectedPiece = null;
  hintLayer.innerHTML = "";
  renderAllPieces();
  updateOverlapHighlights();
}

function setupBoard() {
  BOARD.points = [
    { x: BOARD.x, y: BOARD.y },
    { x: BOARD.x + BOARD.width, y: BOARD.y },
    { x: BOARD.x + BOARD.width, y: BOARD.y + BOARD.height },
    { x: BOARD.x, y: BOARD.y + BOARD.height },
  ];

  const boardPoints = BOARD.points
    .map((point) => `${round(point.x)},${round(point.y)}`)
    .join(" ");

  [boardBack, boardFrame].forEach((polygon) => {
    polygon.setAttribute("points", boardPoints);
  });
}

function renderAllPieces() {
  piecesLayer.innerHTML = "";

  pieces.forEach((piece, index) => {
    const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    polygon.classList.add("piece");
    polygon.dataset.pieceId = piece.id;
    polygon.setAttribute("fill", getWoodTone(index));

    polygon.addEventListener("pointerdown", (event) => startDrag(event, piece));
    polygon.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      startTimerIfNeeded();
      selectPiece(piece);
      if (event.shiftKey) {
        flipPiece(piece);
      } else {
        rotatePiece(piece);
      }
    });

    piece.element = polygon;
    piecesLayer.appendChild(polygon);
    renderPiece(piece);
  });
}

function renderPiece(piece) {
  const points = getWorldPoints(piece)
    .map((point) => `${round(point.x)},${round(point.y)}`)
    .join(" ");

  piece.element.setAttribute("points", points);
  piece.element.classList.toggle("is-selected", selectedPiece === piece);
  piece.element.classList.toggle("selected", selectedPiece === piece);
}

function getWoodTone(index) {
  const tones = [
    "#b8705d",
    "#8fa0a0",
    "#8f9567",
    "#e0d0ae",
    "#c9866b",
    "#c2a15d",
    "#d4c5a0",
    "#9e7d62",
    "#a6a778",
    "#b58b73",
    "#90a6ad",
    "#d8bd84",
    "#c9bba2",
    "#a8795c",
  ];
  return tones[index % tones.length];
}

// ============================================================
// ドラッグ処理
// ============================================================

function startDrag(event, piece) {
  if (event.button === 2) {
    return;
  }

  event.preventDefault();
  startTimerIfNeeded();
  selectPiece(piece);
  piece.element.classList.add("dragging");
  piece.element.setPointerCapture(event.pointerId);
  piecesLayer.appendChild(piece.element);

  const pointer = getSvgPoint(event);
  dragState = {
    piece,
    pointerId: event.pointerId,
    startPointer: pointer,
    startX: piece.x,
    startY: piece.y,
    moved: false,
    pointerType: event.pointerType,
  };
}

svg.addEventListener("pointermove", (event) => {
  if (!dragState || event.pointerId !== dragState.pointerId) {
    return;
  }

  event.preventDefault();
  const pointer = getSvgPoint(event);
  const dx = pointer.x - dragState.startPointer.x;
  const dy = pointer.y - dragState.startPointer.y;

  if (Math.hypot(dx, dy) > TAP_DISTANCE) {
    dragState.moved = true;
  }

  dragState.piece.x = dragState.startX + dx;
  dragState.piece.y = dragState.startY + dy;
  renderPiece(dragState.piece);
  updateOverlapHighlights();
  clearStatus();
});

svg.addEventListener("pointerup", finishPointerAction);
svg.addEventListener("pointercancel", finishPointerAction);

function finishPointerAction(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) {
    return;
  }

  const wasTap = !dragState.moved;
  const wasTouchLike = dragState.pointerType === "touch" || dragState.pointerType === "pen";
  const piece = dragState.piece;
  dragState = null;
  piece.element.classList.remove("dragging");

  if (wasTap && wasTouchLike) {
    rotatePiece(piece);
  } else {
    snapPiece(piece);
  }

  updateOverlapHighlights(true);
  autoCheckCompletion();
}

function getSvgPoint(event) {
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

// ============================================================
// 回転・反転処理
// ============================================================

function rotatePiece(piece) {
  piece.rotation = (piece.rotation + 90) % 360;
  renderPiece(piece);
  snapPiece(piece);
  const overlapped = updateOverlapHighlights(true);
  if (overlapped.size === 0 && !autoCheckCompletion()) {
    setStatus("回転しました。");
  }
}

function flipPiece(piece) {
  piece.flipped = !piece.flipped;
  renderPiece(piece);
  snapPiece(piece);
  const overlapped = updateOverlapHighlights(true);
  if (overlapped.size === 0 && !autoCheckCompletion()) {
    setStatus("反転しました。");
  }
}

function selectPiece(piece) {
  selectedPiece = piece;
  pieces.forEach(renderPiece);
}

// ============================================================
// 自動完成判定処理
// 正解位置とは比較せず、枠内にあるか・重なっていないかだけを見ます。
// ============================================================

function autoCheckCompletion() {
  if (hasCleared) {
    return true;
  }

  if (isPuzzleComplete()) {
    hasCleared = true;
    updateOverlapHighlights(false, pieces);
    const finalTime = formatElapsedTime(startTime === null ? 0 : Date.now() - startTime);
    setStatus("完成");
    showClearModal(finalTime);
    return true;
  }
  return false;
}

function isPuzzleComplete() {
  const outsidePieces = pieces.filter((piece) => !isPieceInsideBoard(piece));
  if (outsidePieces.length > 0) {
    updateOverlapHighlights(false);
    return false;
  }

  const overlapPieces = updateOverlapHighlights(false, pieces);
  if (overlapPieces.size > 0) {
    return false;
  }

  return Math.abs(pieceTotalArea - BOARD.area) <= UNIT_SIZE * UNIT_SIZE * 0.75;
}

function isPieceInsideBoard(piece) {
  return getWorldPoints(piece).every((point) => {
    return isPointOnPolygonBoundary(point, BOARD.points) || isPointStrictlyInsidePolygon(point, BOARD.points);
  });
}

function findOverlapPair() {
  for (let i = 0; i < pieces.length; i += 1) {
    for (let j = i + 1; j < pieces.length; j += 1) {
      if (polygonsOverlap(getWorldPoints(pieces[i]), getWorldPoints(pieces[j]))) {
        return [pieces[i], pieces[j]];
      }
    }
  }
  return null;
}

function findOverlapPieces(targetPieces = getBoardRelatedPieces()) {
  const overlapped = new Set();
  for (let i = 0; i < targetPieces.length; i += 1) {
    for (let j = i + 1; j < targetPieces.length; j += 1) {
      if (polygonsOverlap(getWorldPoints(targetPieces[i]), getWorldPoints(targetPieces[j]))) {
        overlapped.add(targetPieces[i]);
        overlapped.add(targetPieces[j]);
      }
    }
  }
  return overlapped;
}

function updateOverlapHighlights(showMessage = false, targetPieces = getBoardRelatedPieces()) {
  const overlapped = findOverlapPieces(targetPieces);
  pieces.forEach((piece) => {
    const isOverlap = overlapped.has(piece);
    piece.element.classList.toggle("overlap", isOverlap);
    piece.element.classList.toggle("valid", !isOverlap);
  });

  if (showMessage && overlapped.size > 0) {
    setStatus("少し重なっているようです。", true);
  }

  return overlapped;
}

function getBoardRelatedPieces() {
  return pieces.filter(pieceIntersectsBoard);
}

function pieceIntersectsBoard(piece) {
  const bounds = getPolygonBounds(getWorldPoints(piece));
  return rectanglesOverlap(
    bounds,
    {
      minX: BOARD.x - OVERLAP_BOARD_MARGIN,
      maxX: BOARD.x + BOARD.width + OVERLAP_BOARD_MARGIN,
      minY: BOARD.y - OVERLAP_BOARD_MARGIN,
      maxY: BOARD.y + BOARD.height + OVERLAP_BOARD_MARGIN,
    }
  );
}

function rectanglesOverlap(a, b) {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

function polygonsOverlap(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];

    for (let j = 0; j < b.length; j += 1) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if (segmentsProperlyCross(a1, a2, b1, b2)) {
        return true;
      }
    }
  }

  return (
    a.some((point) => isPointStrictlyInsidePolygon(point, b)) ||
    b.some((point) => isPointStrictlyInsidePolygon(point, a))
  );
}

function segmentsProperlyCross(a, b, c, d) {
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);

  return (
    abC * abD < -EPSILON &&
    cdA * cdB < -EPSILON
  );
}

function isPointStrictlyInsidePolygon(point, polygon) {
  if (isPointOnPolygonBoundary(point, polygon)) {
    return false;
  }

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const current = polygon[i];
    const previous = polygon[j];
    const intersects =
      current.y > point.y !== previous.y > point.y &&
      point.x <
        ((previous.x - current.x) * (point.y - current.y)) /
          (previous.y - current.y) +
          current.x;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

function isPointOnPolygonBoundary(point, polygon) {
  return polygon.some((current, index) => {
    const next = polygon[(index + 1) % polygon.length];
    return isPointOnSegment(point, current, next);
  });
}

function isPointOnSegment(point, a, b) {
  const area = Math.abs(cross(a, b, point));
  const minX = Math.min(a.x, b.x) - EPSILON;
  const maxX = Math.max(a.x, b.x) + EPSILON;
  const minY = Math.min(a.y, b.y) - EPSILON;
  const maxY = Math.max(a.y, b.y) + EPSILON;

  return area <= EPSILON && point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY;
}

function cross(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function polygonArea(points) {
  const total = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  return Math.abs(total) / 2;
}

function getWorldPoints(piece) {
  return getPointsForState(piece, piece);
}

function getPointsForState(piece, state) {
  const rotation = state.rotation ?? piece.rotation;
  const flipped = state.flipped ?? piece.flipped;
  const x = state.x ?? piece.x;
  const y = state.y ?? piece.y;
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  return piece.localPoints.map((point) => {
    const flippedX = flipped ? piece.width - point.x : point.x;
    const dx = flippedX - piece.center.x;
    const dy = point.y - piece.center.y;

    return {
      x: x + piece.center.x + dx * cos - dy * sin,
      y: y + piece.center.y + dx * sin + dy * cos,
    };
  });
}

// ============================================================
// 吸着処理
// グリッド線は表示せず、盤面近くでだけ見えない内部単位へ寄せます。
// ============================================================

function snapPiece(piece) {
  if (!isNearBoard(piece)) {
    renderPiece(piece);
    return;
  }

  const before = { x: piece.x, y: piece.y };
  const gridTarget = getGridSnapPosition(piece);
  piece.x = gridTarget.x;
  piece.y = gridTarget.y;

  const edgeDelta = getEdgeSnapDelta(piece);
  piece.x += edgeDelta.x;
  piece.y += edgeDelta.y;

  renderPiece(piece);

  if (Math.abs(piece.x - before.x) > EPSILON || Math.abs(piece.y - before.y) > EPSILON) {
    animateSnap(piece);
  }
}

function getGridSnapPosition(piece) {
  return {
    x: BOARD.x + Math.round((piece.x - BOARD.x) / SNAP_SIZE) * SNAP_SIZE,
    y: BOARD.y + Math.round((piece.y - BOARD.y) / SNAP_SIZE) * SNAP_SIZE,
  };
}

function isNearBoard(piece) {
  const bounds = getPolygonBounds(getWorldPoints(piece));
  return !(
    bounds.maxX < BOARD.x - SNAP_MARGIN ||
    bounds.minX > BOARD.x + BOARD.width + SNAP_MARGIN ||
    bounds.maxY < BOARD.y - SNAP_MARGIN ||
    bounds.minY > BOARD.y + BOARD.height + SNAP_MARGIN
  );
}

function getEdgeSnapDelta(piece) {
  const bounds = getPolygonBounds(getWorldPoints(piece));
  const xCandidates = [
    BOARD.x - bounds.minX,
    BOARD.x + BOARD.width - bounds.maxX,
  ];
  const yCandidates = [
    BOARD.y - bounds.minY,
    BOARD.y + BOARD.height - bounds.maxY,
  ];

  pieces.forEach((other) => {
    if (other === piece) {
      return;
    }
    const otherBounds = getPolygonBounds(getWorldPoints(other));
    xCandidates.push(otherBounds.minX - bounds.maxX, otherBounds.maxX - bounds.minX);
    yCandidates.push(otherBounds.minY - bounds.maxY, otherBounds.maxY - bounds.minY);
  });

  return {
    x: getClosestSmallDelta(xCandidates),
    y: getClosestSmallDelta(yCandidates),
  };
}

function getClosestSmallDelta(candidates) {
  return candidates.reduce((best, current) => {
    if (Math.abs(current) > EDGE_SNAP_DISTANCE) {
      return best;
    }
    return Math.abs(current) < Math.abs(best) ? current : best;
  }, 0);
}

function getPolygonBounds(points) {
  return {
    minX: Math.min(...points.map((point) => point.x)),
    maxX: Math.max(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}

function animateSnap(piece) {
  piece.element.classList.remove("snapping");
  piece.element.getBoundingClientRect();
  piece.element.classList.add("snapping");
  window.setTimeout(() => piece.element.classList.remove("snapping"), 190);
}

// ============================================================
// リセット処理
// ============================================================

function resetPuzzle() {
  hasCleared = false;
  startTime = null;
  clearOverlay.hidden = true;
  applyStartState(currentStartState);
  setStatus("ピースを選んで動かしてください。");
}

// ============================================================
// UI
// ============================================================

function bindControls() {
  hintButton.addEventListener("click", showHint);
  flipButton.addEventListener("click", () => {
    if (!selectedPiece) {
      setStatus("反転するピースを選んでください。", true);
      return;
    }
    startTimerIfNeeded();
    flipPiece(selectedPiece);
  });
  resetButton.addEventListener("click", resetPuzzle);
  playAgainButton.addEventListener("click", newGame);
}

function showHint() {
  showSampleGhost();
  setStatus("この位置も一例です。");
}

function showSampleGhost() {
  const targetPiece =
    pieces.find((piece) => !isPieceInsideBoard(piece)) ||
    pieces.find((piece) => piece.element.classList.contains("overlap")) ||
    selectedPiece ||
    pieces[0];
  const sample = sampleSolution.find((entry) => entry.id === targetPiece.id);
  const ghost = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  const points = getPointsForState(targetPiece, sample)
    .map((point) => `${round(point.x)},${round(point.y)}`)
    .join(" ");

  ghost.setAttribute("points", points);
  ghost.classList.add("hint-ghost");
  targetPiece.element.classList.add("hint-target");
  hintLayer.innerHTML = "";
  hintLayer.appendChild(ghost);
  window.setTimeout(() => {
    ghost.remove();
    targetPiece.element.classList.remove("hint-target");
  }, GHOST_DURATION);
}

function buildSampleSolution() {
  return pieces.map((piece) => ({
    id: piece.id,
    x: BOARD.x + piece.origin.x * BOARD.unit,
    y: BOARD.y + piece.origin.y * BOARD.unit,
    rotation: 0,
    flipped: false,
  }));
}

function startTimerIfNeeded() {
  if (startTime === null && !hasCleared) {
    startTime = Date.now();
  }
}

function formatElapsedTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function showClearModal(finalTime) {
  clearTime.textContent = finalTime;
  clearOverlay.hidden = false;
}

function setStatus(message, isWarning = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-warning", isWarning);
}

function clearStatus() {
  statusMessage.textContent = "";
  statusMessage.classList.remove("is-warning");
}

function round(value) {
  return Math.round(value * 100) / 100;
}
