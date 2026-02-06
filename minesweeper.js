(() => {
  'use strict';

  const DIFFICULTIES = {
    beginner:     { cols: 9,  rows: 9,  mines: 10 },
    intermediate: { cols: 16, rows: 16, mines: 40 },
    expert:       { cols: 30, rows: 16, mines: 99 },
  };

  let difficulty = 'beginner';
  let cols, rows, mineCount;
  let board;        // 2D array of cell data
  let revealed;     // 2D array of booleans
  let flagged;      // 2D array of booleans
  let gameOver;
  let gameWon;
  let firstClick;
  let flagsPlaced;
  let timerInterval;
  let seconds;

  const boardEl = document.getElementById('board');
  const resetBtn = document.getElementById('reset-btn');
  const minesLeftEl = document.getElementById('mines-left');
  const timeEl = document.getElementById('time');
  const difficultyBtns = document.querySelectorAll('#difficulty-buttons button');

  // ----- Initialization -----

  function init() {
    const config = DIFFICULTIES[difficulty];
    cols = config.cols;
    rows = config.rows;
    mineCount = config.mines;

    board = Array.from({ length: rows }, () => Array(cols).fill(0));
    revealed = Array.from({ length: rows }, () => Array(cols).fill(false));
    flagged = Array.from({ length: rows }, () => Array(cols).fill(false));

    gameOver = false;
    gameWon = false;
    firstClick = true;
    flagsPlaced = 0;
    seconds = 0;

    clearInterval(timerInterval);
    timerInterval = null;

    resetBtn.textContent = '😀';
    minesLeftEl.textContent = String(mineCount).padStart(3, '0');
    timeEl.textContent = '000';
    document.getElementById('app').classList.remove('game-won');

    renderBoard();
  }

  function placeMines(safeRow, safeCol) {
    // Collect safe zone (3x3 around first click)
    const safeSet = new Set();
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = safeRow + dr;
        const c = safeCol + dc;
        if (r >= 0 && r < rows && c >= 0 && c < cols) {
          safeSet.add(r * cols + c);
        }
      }
    }

    let placed = 0;
    while (placed < mineCount) {
      const r = Math.floor(Math.random() * rows);
      const c = Math.floor(Math.random() * cols);
      if (board[r][c] !== -1 && !safeSet.has(r * cols + c)) {
        board[r][c] = -1;
        placed++;
      }
    }

    // Calculate numbers
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (board[r][c] === -1) continue;
        let count = 0;
        forEachNeighbor(r, c, (nr, nc) => {
          if (board[nr][nc] === -1) count++;
        });
        board[r][c] = count;
      }
    }
  }

  // ----- Rendering -----

  function renderBoard() {
    boardEl.innerHTML = '';
    boardEl.style.gridTemplateColumns = `repeat(${cols}, 32px)`;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = r;
        cell.dataset.col = c;

        cell.addEventListener('click', () => handleClick(r, c));
        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          handleRightClick(r, c);
        });
        cell.addEventListener('mousedown', () => {
          if (!gameOver && !gameWon && !revealed[r][c] && !flagged[r][c]) {
            resetBtn.textContent = '😮';
          }
        });
        cell.addEventListener('mouseup', () => {
          if (!gameOver && !gameWon) {
            resetBtn.textContent = '😀';
          }
        });

        boardEl.appendChild(cell);
      }
    }
  }

  function updateCell(r, c) {
    const index = r * cols + c;
    const cell = boardEl.children[index];
    if (!cell) return;

    cell.className = 'cell';
    cell.textContent = '';
    cell.removeAttribute('data-number');

    if (revealed[r][c]) {
      cell.classList.add('revealed');
      if (board[r][c] === -1) {
        cell.classList.add('mine');
        cell.innerHTML = '<span class="mine-icon">💣</span>';
      } else if (board[r][c] > 0) {
        cell.textContent = board[r][c];
        cell.dataset.number = board[r][c];
      }
    } else if (flagged[r][c]) {
      cell.classList.add('flagged');
      cell.innerHTML = '<span class="flag">🚩</span>';
    }
  }

  // ----- Game Logic -----

  function handleClick(r, c) {
    if (gameOver || gameWon) return;
    if (flagged[r][c]) return;
    if (revealed[r][c]) {
      // Chord: if all neighboring mines are flagged, reveal remaining neighbors
      chordReveal(r, c);
      return;
    }

    if (firstClick) {
      firstClick = false;
      placeMines(r, c);
      startTimer();
    }

    if (board[r][c] === -1) {
      triggerLoss(r, c);
      return;
    }

    reveal(r, c);
    checkWin();
  }

  function handleRightClick(r, c) {
    if (gameOver || gameWon) return;
    if (revealed[r][c]) return;

    flagged[r][c] = !flagged[r][c];
    flagsPlaced += flagged[r][c] ? 1 : -1;

    minesLeftEl.textContent = String(Math.max(0, mineCount - flagsPlaced)).padStart(3, '0');
    updateCell(r, c);
  }

  function reveal(r, c) {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    if (revealed[r][c] || flagged[r][c]) return;

    revealed[r][c] = true;
    updateCell(r, c);

    // Flood fill for empty cells
    if (board[r][c] === 0) {
      forEachNeighbor(r, c, (nr, nc) => reveal(nr, nc));
    }
  }

  function chordReveal(r, c) {
    if (!revealed[r][c] || board[r][c] <= 0) return;

    let adjacentFlags = 0;
    forEachNeighbor(r, c, (nr, nc) => {
      if (flagged[nr][nc]) adjacentFlags++;
    });

    if (adjacentFlags !== board[r][c]) return;

    let hitMine = false;
    forEachNeighbor(r, c, (nr, nc) => {
      if (!revealed[nr][nc] && !flagged[nr][nc]) {
        if (board[nr][nc] === -1) {
          hitMine = true;
          triggerLoss(nr, nc);
        } else {
          reveal(nr, nc);
        }
      }
    });

    if (!hitMine) checkWin();
  }

  function triggerLoss(triggerRow, triggerCol) {
    gameOver = true;
    clearInterval(timerInterval);
    resetBtn.textContent = '😵';

    // Reveal all mines
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (board[r][c] === -1) {
          revealed[r][c] = true;
          updateCell(r, c);
        }
        // Show wrongly flagged cells
        if (flagged[r][c] && board[r][c] !== -1) {
          const index = r * cols + c;
          const cell = boardEl.children[index];
          cell.classList.add('revealed');
          cell.innerHTML = '❌';
        }
      }
    }

    // Highlight triggered mine
    const triggerIndex = triggerRow * cols + triggerCol;
    const triggerCell = boardEl.children[triggerIndex];
    if (triggerCell) {
      triggerCell.classList.add('mine-triggered');
    }
  }

  function checkWin() {
    let unrevealedSafe = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!revealed[r][c] && board[r][c] !== -1) {
          unrevealedSafe++;
        }
      }
    }

    if (unrevealedSafe === 0) {
      gameWon = true;
      clearInterval(timerInterval);
      resetBtn.textContent = '😎';
      document.getElementById('app').classList.add('game-won');

      // Auto-flag remaining mines
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (board[r][c] === -1 && !flagged[r][c]) {
            flagged[r][c] = true;
            updateCell(r, c);
          }
        }
      }
      minesLeftEl.textContent = '000';
    }
  }

  // ----- Timer -----

  function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
      seconds++;
      if (seconds > 999) seconds = 999;
      timeEl.textContent = String(seconds).padStart(3, '0');
    }, 1000);
  }

  // ----- Helpers -----

  function forEachNeighbor(r, c, fn) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          fn(nr, nc);
        }
      }
    }
  }

  // ----- Event Listeners -----

  resetBtn.addEventListener('click', init);

  difficultyBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      difficultyBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      difficulty = btn.dataset.difficulty;
      init();
    });
  });

  // Prevent context menu on the board
  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

  // Start
  init();
})();
