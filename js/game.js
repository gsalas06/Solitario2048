/* ============================================================
   SOLITARIO 2048 – Game Logic
   Tecnologías: JavaScript puro (ES6+), sin frameworks
   ============================================================ */

(function () {
    'use strict';

    // ── Configuration ──────────────────────────────────────────
    const CONFIG = {
        MAX_ROWS: 8,           // Máximo de cartas por columna antes de perder
        NUM_COLUMNS: 4,
        TARGET_VALUE: 2048,
        CARD_VALUES: [2, 4, 8, 16, 32], // Valores posibles para generar cartas
        MERGE_DELAY: 350,      // ms – tiempo de animación de fusión
        CLEAR_DELAY: 550,      // ms – tiempo de animación de limpieza de columna
        DROP_DELAY: 300,       // ms – tiempo de animación de caída
    };

    // ── Game State ─────────────────────────────────────────────
    let state = {
        columns: [[], [], [], []], // Cada columna es un array de valores numéricos
        score: 0,
        nextCard: 0,
        isProcessing: false,     // Bloquea interacciones durante animaciones
        gameOver: false,
    };

    // ── DOM References ─────────────────────────────────────────
    const DOM = {
        scoreValue: document.getElementById('score-value'),
        nextCard: document.getElementById('next-card'),
        columns: Array.from({ length: CONFIG.NUM_COLUMNS }, (_, i) =>
            document.getElementById(`col-${i}`)
        ),
        cells: Array.from({ length: CONFIG.NUM_COLUMNS }, (_, i) =>
            document.getElementById(`cells-${i}`)
        ),
        btnRestart: document.getElementById('btn-restart'),
        gameOverOverlay: document.getElementById('game-over-overlay'),
        finalScoreValue: document.getElementById('final-score-value'),
        btnPlayAgain: document.getElementById('btn-play-again'),
        clearNotification: document.getElementById('clear-notification'),
    };

    // ── Utilities ──────────────────────────────────────────────

    /**
     * Genera un valor de carta aleatorio del array de valores posibles.
     */
    function generateCardValue() {
        // Peso mayor a valores bajos para mantener el juego interesante
        const weights = [40, 30, 15, 10, 5]; // Pesos para [2, 4, 8, 16, 32]
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        let random = Math.random() * totalWeight;

        for (let i = 0; i < CONFIG.CARD_VALUES.length; i++) {
            random -= weights[i];
            if (random <= 0) {
                return CONFIG.CARD_VALUES[i];
            }
        }
        return CONFIG.CARD_VALUES[0];
    }

    /**
     * Espera un cierto número de milisegundos (para animaciones).
     */
    function wait(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // ── Rendering ──────────────────────────────────────────────

    /**
     * Renderiza todas las cartas de una columna específica.
     */
    function renderColumn(colIndex) {
        const cellsContainer = DOM.cells[colIndex];
        cellsContainer.innerHTML = '';

        state.columns[colIndex].forEach((value, rowIndex) => {
            const card = createCardElement(value);
            card.dataset.row = rowIndex;
            cellsContainer.appendChild(card);
        });
    }

    /**
     * Renderiza todas las columnas del tablero.
     */
    function renderBoard() {
        for (let i = 0; i < CONFIG.NUM_COLUMNS; i++) {
            renderColumn(i);
        }
    }

    /**
     * Crea un elemento DOM de carta con el valor dado.
     */
    function createCardElement(value) {
        const card = document.createElement('div');
        card.classList.add('card');
        card.dataset.value = value;
        card.textContent = value;
        return card;
    }

    /**
     * Actualiza la visualización de la próxima carta.
     */
    function renderNextCard() {
        DOM.nextCard.dataset.value = state.nextCard;
        DOM.nextCard.textContent = state.nextCard;

        // Pequeña animación de entrada
        DOM.nextCard.classList.remove('pop-in');
        // Trigger reflow para reiniciar la animación
        void DOM.nextCard.offsetWidth;
        DOM.nextCard.classList.add('pop-in');
    }

    /**
     * Actualiza el marcador de puntos en la UI.
     */
    function renderScore() {
        DOM.scoreValue.textContent = state.score;
        // Animación bump
        DOM.scoreValue.classList.add('bump');
        setTimeout(() => DOM.scoreValue.classList.remove('bump'), 300);
    }

    // ── Game Logic ─────────────────────────────────────────────

    /**
     * Inicializa o reinicia el juego.
     */
    function initGame() {
        state = {
            columns: [[], [], [], []],
            score: 0,
            nextCard: generateCardValue(),
            isProcessing: false,
            gameOver: false,
        };

        renderBoard();
        renderNextCard();
        renderScore();
        hideGameOver();

        // Habilitar columnas
        DOM.columns.forEach(col => col.classList.remove('disabled'));
    }

    /**
     * Coloca la carta actual en la columna indicada.
     * Maneja la animación de caída y dispara la fusión recursiva.
     */
    async function dropCard(colIndex) {
        if (state.isProcessing || state.gameOver) return;

        const column = state.columns[colIndex];

        // Verificar si la columna está llena
        if (column.length >= CONFIG.MAX_ROWS) {
            // Intentar fusionar igualmente (en caso de que la carta superior sea igual)
            // Si no se puede, es game over
            const topValue = column[column.length - 1];
            if (topValue !== state.nextCard) {
                triggerGameOver();
                return;
            }
        }

        state.isProcessing = true;

        const cardValue = state.nextCard;

        // Agregar la carta a la columna
        column.push(cardValue);
        renderColumn(colIndex);

        // Animar la caída de la última carta
        const cellsContainer = DOM.cells[colIndex];
        const lastCard = cellsContainer.lastElementChild;
        if (lastCard) {
            lastCard.classList.add('dropping');
        }

        await wait(CONFIG.DROP_DELAY);

        // Ejecutar fusiones recursivas
        await processMerges(colIndex);

        // Verificar si alguna columna se desbordó
        if (column.length > CONFIG.MAX_ROWS) {
            triggerGameOver();
            return;
        }

        // Generar siguiente carta
        state.nextCard = generateCardValue();
        renderNextCard();

        state.isProcessing = false;

        // Verificar si TODAS las columnas están llenas (game over)
        checkGameOver();
    }

    /**
     * Procesa fusiones recursivas en una columna.
     * Si la carta superior es igual a la de abajo, se fusionan.
     * Continúa recursivamente si la carta resultante coincide con la siguiente debajo.
     */
    async function processMerges(colIndex) {
        const column = state.columns[colIndex];

        // Se necesitan al menos 2 cartas para fusionar
        if (column.length < 2) return;

        const topIndex = column.length - 1;
        const topValue = column[topIndex];
        const belowValue = column[topIndex - 1];

        if (topValue === belowValue) {
            // ¡Fusión!
            const newValue = topValue * 2;

            // Sumar puntos
            state.score += newValue;
            renderScore();

            // Remover la carta superior
            column.pop();
            // Actualizar la carta de abajo con el nuevo valor
            column[topIndex - 1] = newValue;

            // Renderizar con animación
            renderColumn(colIndex);

            const cellsContainer = DOM.cells[colIndex];
            const mergedCard = cellsContainer.lastElementChild;
            if (mergedCard) {
                mergedCard.classList.add('merging');
            }

            await wait(CONFIG.MERGE_DELAY);

            // Verificar si se alcanzó 2048
            if (newValue >= CONFIG.TARGET_VALUE) {
                await clearColumn(colIndex);
                return;
            }

            // Recursión: verificar si la nueva carta puede fusionar con la de abajo
            await processMerges(colIndex);
        }
    }

    /**
     * Limpia toda una columna cuando se alcanza 2048.
     * Efecto especial: la columna se "limpia" para dar espacio.
     */
    async function clearColumn(colIndex) {
        // Bonus de puntos por limpiar
        state.score += 2048;
        renderScore();

        // Animar la limpieza
        const cellsContainer = DOM.cells[colIndex];
        const cards = cellsContainer.querySelectorAll('.card');
        cards.forEach(card => card.classList.add('clearing'));

        // Mostrar notificación
        showClearNotification();

        await wait(CONFIG.CLEAR_DELAY);

        // Vaciar la columna
        state.columns[colIndex] = [];
        renderColumn(colIndex);
    }

    /**
     * Muestra la notificación de columna limpiada.
     */
    function showClearNotification() {
        DOM.clearNotification.classList.remove('hidden');
        setTimeout(() => {
            DOM.clearNotification.classList.add('hidden');
        }, 2200);
    }

    /**
     * Verifica si el juego terminó (todas las columnas llenas sin posibilidad de fusión).
     */
    function checkGameOver() {
        const allFull = state.columns.every(col => col.length >= CONFIG.MAX_ROWS);

        if (allFull) {
            // Verificar si la carta actual puede fusionar con alguna carta superior
            const canMerge = state.columns.some(col => {
                const topValue = col[col.length - 1];
                return topValue === state.nextCard;
            });

            if (!canMerge) {
                triggerGameOver();
            }
        }
    }

    /**
     * Dispara el estado de Game Over.
     */
    function triggerGameOver() {
        state.gameOver = true;
        state.isProcessing = false;

        // Deshabilitar columnas
        DOM.columns.forEach(col => col.classList.add('disabled'));

        // Mostrar overlay
        DOM.finalScoreValue.textContent = state.score;
        DOM.gameOverOverlay.classList.remove('hidden');
    }

    /**
     * Oculta el overlay de Game Over.
     */
    function hideGameOver() {
        DOM.gameOverOverlay.classList.add('hidden');
    }

    // ── Event Listeners ────────────────────────────────────────

    // Click en columnas para soltar cartas
    DOM.columns.forEach((colElement, index) => {
        colElement.addEventListener('click', () => {
            dropCard(index);
        });
    });

    // Botón de reiniciar
    DOM.btnRestart.addEventListener('click', () => {
        initGame();
    });

    // Botón "Jugar de Nuevo" en el modal de Game Over
    DOM.btnPlayAgain.addEventListener('click', () => {
        initGame();
    });

    // Soporte de teclado (1-4 para columnas)
    document.addEventListener('keydown', (e) => {
        if (state.isProcessing || state.gameOver) return;

        const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3 };
        if (keyMap.hasOwnProperty(e.key)) {
            dropCard(keyMap[e.key]);
        }
    });

    // ── Initialization ─────────────────────────────────────────
    initGame();

})();
