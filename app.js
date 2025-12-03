const fileInput = document.getElementById("file");
const playBtn = document.getElementById("play");
const stopBtn = document.getElementById("stop");
const cellSizeSelect = document.getElementById("cellSize");
const fpsCounter = document.getElementById("fps");
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
let audioCtx = null;
let analyser = null;
let freqData, timeData;
let buffer = null;
let sourceNode = null;
let isPlaying = false;
let grid, cols, rows;
let cellSize = Number(cellSizeSelect.value);
let width = canvas.width, height = canvas.height;
let rafId = null;
function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor((window.innerWidth - 60) * ratio);
  canvas.height = Math.floor((window.innerHeight - 260) * ratio);
  width = canvas.width;
  height = canvas.height;
  resetGrid();
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

cellSizeSelect.addEventListener("change", () => {
  cellSize = Number(cellSizeSelect.value);
  resetGrid();
});
fileInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  stopAudioAndLoop();

  if (!audioCtx) audioCtx = new AudioContext();

  const arrayBuffer = await file.arrayBuffer();
  buffer = await audioCtx.decodeAudioData(arrayBuffer);

  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;

  freqData = new Uint8Array(analyser.frequencyBinCount);
  timeData = new Uint8Array(analyser.fftSize);

  resetGrid();
});
playBtn.addEventListener("click", async () => {
  if (!buffer) return alert("Select an MP3 first");

  stopAudioAndLoop();

  if (!audioCtx) audioCtx = new AudioContext();
  await audioCtx.resume();

  sourceNode = audioCtx.createBufferSource();
  sourceNode.buffer = buffer;
  sourceNode.connect(analyser);
  analyser.connect(audioCtx.destination);
  sourceNode.onended = () => {
    stopAudioAndLoop();
  };

  isPlaying = true;
  sourceNode.start(0);
  startLoop();
});

stopBtn.addEventListener("click", () => {
  stopAudioAndLoop();
});

function stopAudioAndLoop() {
  isPlaying = false;

  if (sourceNode) {
    try { sourceNode.stop(); } catch (e) {}
    sourceNode.disconnect();
    sourceNode = null;
  }

  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function resetGrid() {
  cols = Math.max(4, Math.floor(width / cellSize));
  rows = Math.max(4, Math.floor(height / cellSize));
  grid = new Uint8Array(cols * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random() < 0.12 ? 1 : 0;
}

function getIndex(x, y) {
  x = (x + cols) % cols;
  y = (y + rows) % rows;
  return y * cols + x;
}

function stepCA(lowEnergy) {
  const next = new Uint8Array(grid.length);

  const birthLow = Math.floor(2 + lowEnergy * 3);
  const birthHigh = Math.floor(3 + lowEnergy * 4);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let n = 0;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++)
          if (ox !== 0 || oy !== 0) n += grid[getIndex(x + ox, y + oy)];

      const i = getIndex(x, y);

      if (grid[i]) {
        next[i] = n === 2 || n === 3 ? 1 : 0;
      } else {
        next[i] = (n >= birthLow && n <= birthHigh) ? 1 : 0;
      }
    }
  }
  grid = next;
}

function computeCentroid(data) {
  let num = 0, den = 0;
  for (let i = 0; i < data.length; i++) {
    num += i * data[i];
    den += data[i];
  }
  return den ? (num / den) / data.length : 0;
}

function drawGrid(hue) {
  ctx.clearRect(0, 0, width, height);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (grid[getIndex(x, y)]) {
        ctx.fillStyle = `hsl(${hue}, 60%, 55%)`;
        ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }
}


function startLoop() {
  const loop = () => {
    if (!isPlaying) return;

    analyser.getByteFrequencyData(freqData);

    const lowEnergy = freqData.slice(0, 20).reduce((a, b) => a + b, 0) / (20 * 255);
    const centroid = computeCentroid(freqData);
    const hue = Math.floor(centroid * 360);

    stepCA(lowEnergy);
    drawGrid(hue);

    rafId = requestAnimationFrame(loop);
  };
  loop();
}
