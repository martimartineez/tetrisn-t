(() => {
    const COLS = 10;
    const ROWS = 20;
    const BLOCK = 30;
    const PREVIEW_BLOCK = 22;

    const COLORS = {
        I: '#00f0f0',
        O: '#f0f000',
        T: '#a000f0',
        S: '#00f000',
        Z: '#f00000',
        J: '#0000f0',
        L: '#f0a000',
    };

    const SHAPES = {
        I: [[0,0],[1,0],[2,0],[3,0]],
        O: [[0,0],[1,0],[0,1],[1,1]],
        T: [[0,0],[1,0],[2,0],[1,1]],
        S: [[1,0],[2,0],[0,1],[1,1]],
        Z: [[0,0],[1,0],[1,1],[2,1]],
        J: [[0,0],[1,0],[2,0],[0,1]],
        L: [[0,0],[1,0],[2,0],[2,1]],
    };

    const PIECE_NAMES = ['I','O','T','S','Z','J','L'];

    const SCORE_TABLE = { 0: 0, 1: 100, 2: 300, 3: 500, 4: 800 };

    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = COLS * BLOCK;
    canvas.height = ROWS * BLOCK;

    const nextCanvas = document.getElementById('next-canvas');
    const nextCtx = nextCanvas.getContext('2d');
    const holdCanvas = document.getElementById('hold-canvas');
    const holdCtx = holdCanvas.getContext('2d');

    const overlay = document.getElementById('overlay');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayMessage = document.getElementById('overlay-message');
    const scoreEl = document.getElementById('score');
    const levelEl = document.getElementById('level');
    const linesEl = document.getElementById('lines');

    let board = [];
    let currentPiece = null;
    let nextPiece = null;
    let holdPiece = null;
    let canHold = true;
    let bag = [];
    let score = 0;
    let level = 1;
    let totalLines = 0;
    let gameState = 'menu'; // menu, playing, paused, gameover
    let dropTimer = 0;
    let lastTime = 0;
    let lockDelay = 0;
    let lockDelayMax = 500;
    let lockMoves = 0;
    let lockMovesMax = 15;
    let isLocking = false;

    const keys = {};
    let dasTimer = 0;
    let dasDelay = 170;
    let dasRepeat = 50;
    let dasDirection = 0;
    let dasActive = false;

    let softDropping = false;

    function createBoard() {
        board = [];
        for (let r = 0; r < ROWS; r++) {
            board.push(new Array(COLS).fill(null));
        }
    }

    function shuffleBag() {
        bag = [...PIECE_NAMES];
        for (let i = bag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [bag[i], bag[j]] = [bag[j], bag[i]];
        }
    }

    function nextFromBag() {
        if (bag.length === 0) shuffleBag();
        return bag.pop();
    }

    function createPiece(name) {
        const cells = SHAPES[name].map(c => [...c]);
        const minX = Math.min(...cells.map(c => c[0]));
        const maxX = Math.max(...cells.map(c => c[0]));
        const w = maxX - minX + 1;
        return {
            name,
            cells,
            x: Math.floor((COLS - w) / 2) - minX,
            y: name === 'I' ? -1 : 0,
        };
    }

    function getCells(piece) {
        return piece.cells.map(c => [c[0] + piece.x, c[1] + piece.y]);
    }

    function isValid(piece) {
        for (const [cx, cy] of getCells(piece)) {
            if (cx < 0 || cx >= COLS || cy >= ROWS) return false;
            if (cy >= 0 && board[cy][cx]) return false;
        }
        return true;
    }

    function rotateCells(cells) {
        const minX = Math.min(...cells.map(c => c[0]));
        const maxX = Math.max(...cells.map(c => c[0]));
        const minY = Math.min(...cells.map(c => c[1]));
        const maxY = Math.max(...cells.map(c => c[1]));
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        return cells.map(c => [
            Math.round(cx - (c[1] - cy) + (maxX - minX) % 2 * 0.5 - (maxX - minX) % 2 * 0.5),
            Math.round(cy + (c[0] - cx) + (maxY - minY) % 2 * 0.5 - (maxY - minY) % 2 * 0.5),
        ]);
    }

    function rotateCW(piece) {
        const newCells = [];
        const minX = Math.min(...piece.cells.map(c => c[0]));
        const maxX = Math.max(...piece.cells.map(c => c[0]));
        const minY = Math.min(...piece.cells.map(c => c[1]));
        const maxY = Math.max(...piece.cells.map(c => c[1]));
        const size = Math.max(maxX - minX, maxY - minY) + 1;
        for (const [cx, cy] of piece.cells) {
            newCells.push([size - 1 - cy + minY, cx - minX + minY]);
        }
        return newCells;
    }

    function tryRotate() {
        if (!currentPiece || currentPiece.name === 'O') return;
        const oldCells = currentPiece.cells.map(c => [...c]);
        currentPiece.cells = rotateCW(currentPiece);

        const kicks = [
            [0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -2]
        ];
        for (const [kx, ky] of kicks) {
            const test = { ...currentPiece, x: currentPiece.x + kx, y: currentPiece.y + ky };
            if (isValid(test)) {
                currentPiece.x += kx;
                currentPiece.y += ky;
                resetLockIfNeeded();
                return;
            }
        }
        currentPiece.cells = oldCells;
    }

    function hardDrop() {
        if (!currentPiece) return;
        let dropDist = 0;
        while (true) {
            const test = { ...currentPiece, y: currentPiece.y + 1 };
            if (!isValid(test)) break;
            currentPiece.y++;
            dropDist++;
        }
        score += dropDist * 2;
        lockPiece();
    }

    function lockPiece() {
        const cells = getCells(currentPiece);
        for (const [cx, cy] of cells) {
            if (cy < 0) {
                gameOver();
                return;
            }
            board[cy][cx] = currentPiece.name;
        }
        const cleared = clearLines();
        if (cleared > 0) {
            score += SCORE_TABLE[cleared] * level;
            totalLines += cleared;
            level = Math.floor(totalLines / 10) + 1;
        }
        canHold = true;
        isLocking = false;
        spawnNext();
    }

    function clearLines() {
        let cleared = 0;
        for (let r = ROWS - 1; r >= 0; r--) {
            if (board[r].every(c => c !== null)) {
                board.splice(r, 1);
                board.unshift(new Array(COLS).fill(null));
                cleared++;
                r++;
            }
        }
        return cleared;
    }

    function spawnNext() {
        currentPiece = nextPiece || createPiece(nextFromBag());
        nextPiece = createPiece(nextFromBag());
        drawNext();
        if (!isValid(currentPiece)) {
            gameOver();
        }
    }

    function hold() {
        if (!canHold || !currentPiece) return;
        canHold = false;
        isLocking = false;
        if (holdPiece) {
            const temp = holdPiece;
            holdPiece = createPiece(currentPiece.name);
            currentPiece = temp;
            currentPiece.x = Math.floor((COLS - getPieceWidth(currentPiece)) / 2);
            currentPiece.y = currentPiece.name === 'I' ? -1 : 0;
        } else {
            holdPiece = createPiece(currentPiece.name);
            spawnNext();
        }
        drawHold();
    }

    function getPieceWidth(piece) {
        const minX = Math.min(...piece.cells.map(c => c[0]));
        const maxX = Math.max(...piece.cells.map(c => c[0]));
        return maxX - minX + 1;
    }

    function gameOver() {
        gameState = 'gameover';
        overlayTitle.textContent = 'GAME OVER';
        overlayMessage.textContent = `Puntaje: ${score} | Presiona ENTER para reiniciar`;
        overlay.classList.remove('hidden');
    }

    function startGame() {
        createBoard();
        score = 0;
        level = 1;
        totalLines = 0;
        bag = [];
        holdPiece = null;
        canHold = true;
        isLocking = false;
        currentPiece = null;
        nextPiece = null;
        spawnNext();
        drawHold();
        gameState = 'playing';
        overlay.classList.add('hidden');
        updateHUD();
    }

    function getDropInterval() {
        const speeds = [800,720,630,550,470,380,300,220,150,100,80,80,80,70,70,70,50,50,50,30];
        return speeds[Math.min(level - 1, speeds.length - 1)];
    }

    function moveLeft() {
        if (!currentPiece) return;
        const test = { ...currentPiece, x: currentPiece.x - 1 };
        if (isValid(test)) {
            currentPiece.x--;
            resetLockIfNeeded();
        }
    }

    function moveRight() {
        if (!currentPiece) return;
        const test = { ...currentPiece, x: currentPiece.x + 1 };
        if (isValid(test)) {
            currentPiece.x++;
            resetLockIfNeeded();
        }
    }

    function moveDown() {
        if (!currentPiece) return false;
        const test = { ...currentPiece, y: currentPiece.y + 1 };
        if (isValid(test)) {
            currentPiece.y++;
            return true;
        }
        return false;
    }

    function resetLockIfNeeded() {
        if (isLocking && lockMoves < lockMovesMax) {
            lockDelay = 0;
            lockMoves++;
        }
    }

    function getGhostY() {
        if (!currentPiece) return 0;
        let gy = currentPiece.y;
        while (isValid({ ...currentPiece, y: gy + 1 })) gy++;
        return gy;
    }

    function drawBlock(context, x, y, color, size, alpha) {
        context.globalAlpha = alpha || 1;
        context.fillStyle = color;
        context.fillRect(x * size, y * size, size, size);
        context.fillStyle = 'rgba(255,255,255,0.15)';
        context.fillRect(x * size, y * size, size, 2);
        context.fillRect(x * size, y * size, 2, size);
        context.fillStyle = 'rgba(0,0,0,0.2)';
        context.fillRect(x * size + size - 2, y * size, 2, size);
        context.fillRect(x * size, y * size + size - 2, size, 2);
        context.globalAlpha = 1;
    }

    function drawBoard() {
        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = '#1a1a1a';
        ctx.lineWidth = 0.5;
        for (let r = 0; r <= ROWS; r++) {
            ctx.beginPath();
            ctx.moveTo(0, r * BLOCK);
            ctx.lineTo(COLS * BLOCK, r * BLOCK);
            ctx.stroke();
        }
        for (let c = 0; c <= COLS; c++) {
            ctx.beginPath();
            ctx.moveTo(c * BLOCK, 0);
            ctx.lineTo(c * BLOCK, ROWS * BLOCK);
            ctx.stroke();
        }

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (board[r][c]) {
                    drawBlock(ctx, c, r, COLORS[board[r][c]], BLOCK);
                }
            }
        }
    }

    function drawCurrent() {
        if (!currentPiece) return;
        const ghostY = getGhostY();
        const cells = getCells(currentPiece);
        const color = COLORS[currentPiece.name];

        for (const [cx, cy] of cells) {
            if (cy >= 0) {
                drawBlock(ctx, cx, ghostY + (cy - currentPiece.y), color, BLOCK, 0.2);
            }
        }

        for (const [cx, cy] of cells) {
            if (cy >= 0) {
                drawBlock(ctx, cx, cy, color, BLOCK);
            }
        }
    }

    function drawPreview(context, piece) {
        context.fillStyle = '#151515';
        context.fillRect(0, 0, 100, 100);
        if (!piece) return;
        const cells = SHAPES[piece.name] || piece.cells;
        const minX = Math.min(...cells.map(c => c[0]));
        const maxX = Math.max(...cells.map(c => c[0]));
        const minY = Math.min(...cells.map(c => c[1]));
        const maxY = Math.max(...cells.map(c => c[1]));
        const pw = maxX - minX + 1;
        const ph = maxY - minY + 1;
        const ox = (100 - pw * PREVIEW_BLOCK) / 2 - minX * PREVIEW_BLOCK;
        const oy = (100 - ph * PREVIEW_BLOCK) / 2 - minY * PREVIEW_BLOCK;
        for (const [cx, cy] of cells) {
            const px = ox + cx * PREVIEW_BLOCK;
            const py = oy + cy * PREVIEW_BLOCK;
            context.fillStyle = COLORS[piece.name];
            context.fillRect(px, py, PREVIEW_BLOCK, PREVIEW_BLOCK);
            context.fillStyle = 'rgba(255,255,255,0.15)';
            context.fillRect(px, py, PREVIEW_BLOCK, 2);
            context.fillRect(px, py, 2, PREVIEW_BLOCK);
            context.fillStyle = 'rgba(0,0,0,0.2)';
            context.fillRect(px + PREVIEW_BLOCK - 2, py, 2, PREVIEW_BLOCK);
            context.fillRect(px, py + PREVIEW_BLOCK - 2, PREVIEW_BLOCK, 2);
        }
    }

    function drawNext() {
        drawPreview(nextCtx, nextPiece);
    }

    function drawHold() {
        drawPreview(holdCtx, holdPiece);
    }

    function updateHUD() {
        scoreEl.textContent = score;
        levelEl.textContent = level;
        linesEl.textContent = totalLines;
    }

    function gameLoop(time) {
        requestAnimationFrame(gameLoop);
        if (gameState !== 'playing') return;

        const dt = time - lastTime;
        lastTime = time;

        handleDAS(dt);

        const interval = getDropInterval();
        const effectiveInterval = softDropping ? Math.min(interval, 50) : interval;

        if (currentPiece) {
            if (isLocking) {
                lockDelay += dt;
                if (lockDelay >= lockDelayMax) {
                    lockPiece();
                } else {
                    const test = { ...currentPiece, y: currentPiece.y + 1 };
                    if (isValid(test)) {
                        isLocking = false;
                    }
                }
            } else {
                dropTimer += dt;
                if (dropTimer >= effectiveInterval) {
                    dropTimer = 0;
                    if (!moveDown()) {
                        isLocking = true;
                        lockDelay = 0;
                        lockMoves = 0;
                    }
                }
            }
        }

        drawBoard();
        drawCurrent();
        updateHUD();
    }

    function handleDAS(dt) {
        if (dasDirection === 0) return;
        dasTimer += dt;
        if (!dasActive) {
            if (dasTimer >= dasDelay) {
                dasActive = true;
                dasTimer = 0;
                if (dasDirection === -1) moveLeft();
                else moveRight();
            }
        } else {
            while (dasTimer >= dasRepeat) {
                dasTimer -= dasRepeat;
                if (dasDirection === -1) moveLeft();
                else moveRight();
            }
        }
    }

    document.addEventListener('keydown', (e) => {
        if (e.repeat && (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'c' || e.key === 'C')) return;

        if (e.key === 'Enter') {
            if (gameState === 'menu' || gameState === 'gameover') {
                startGame();
            }
            return;
        }

        if (e.key === 'p' || e.key === 'P') {
            if (gameState === 'playing') {
                gameState = 'paused';
                overlayTitle.textContent = 'PAUSA';
                overlayMessage.textContent = 'Presiona P para continuar';
                overlay.classList.remove('hidden');
            } else if (gameState === 'paused') {
                gameState = 'playing';
                overlay.classList.add('hidden');
                lastTime = performance.now();
            }
            return;
        }

        if (gameState !== 'playing') return;

        switch (e.key) {
            case 'ArrowLeft':
                e.preventDefault();
                moveLeft();
                dasDirection = -1;
                dasTimer = 0;
                dasActive = false;
                break;
            case 'ArrowRight':
                e.preventDefault();
                moveRight();
                dasDirection = 1;
                dasTimer = 0;
                dasActive = false;
                break;
            case 'ArrowDown':
                e.preventDefault();
                softDropping = true;
                break;
            case 'ArrowUp':
                e.preventDefault();
                tryRotate();
                break;
            case ' ':
                e.preventDefault();
                hardDrop();
                break;
            case 'c':
            case 'C':
                hold();
                break;
        }
    });

    document.addEventListener('keyup', (e) => {
        switch (e.key) {
            case 'ArrowLeft':
                if (dasDirection === -1) {
                    dasDirection = 0;
                    dasActive = false;
                }
                break;
            case 'ArrowRight':
                if (dasDirection === 1) {
                    dasDirection = 0;
                    dasActive = false;
                }
                break;
            case 'ArrowDown':
                softDropping = false;
                break;
        }
    });

    createBoard();
    drawBoard();
    requestAnimationFrame(gameLoop);
})();
