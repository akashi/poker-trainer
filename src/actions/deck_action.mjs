const STORAGE_KEY = 'poker_trainer_deck_v1';

function shuffleIds(ids) {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function createDeckManager(puzzles, storage = globalThis.localStorage) {
  const puzzleMap = new Map(puzzles.map((p) => [p.id, p]));
  const allIds = puzzles.map((p) => p.id);

  function loadState() {
    try {
      const raw = storage ? storage.getItem(STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.queue) && Array.isArray(parsed.wrongIds)) {
          return {
            queue: parsed.queue.filter((id) => puzzleMap.has(id)),
            wrongIds: parsed.wrongIds.filter((id) => puzzleMap.has(id)),
            totalAnswered: Number(parsed.totalAnswered || 0),
            totalCorrect: Number(parsed.totalCorrect || 0)
          };
        }
      }
    } catch {
      // Fallback to fresh state on storage error
    }
    return {
      queue: shuffleIds(allIds),
      wrongIds: [],
      totalAnswered: 0,
      totalCorrect: 0
    };
  }

  let state = loadState();

  function saveState() {
    try {
      if (storage) {
        storage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore quota errors in restricted environments
    }
  }

  function refillQueueIfEmpty() {
    if (state.queue.length === 0) {
      const priority = shuffleIds([...new Set(state.wrongIds)]);
      const prioritySet = new Set(priority);
      const rest = shuffleIds(allIds.filter((id) => !prioritySet.has(id)));
      state.queue = [...priority, ...rest];
      saveState();
    }
  }

  function nextPuzzle() {
    refillQueueIfEmpty();
    const nextId = state.queue[0];
    return puzzleMap.get(nextId) || puzzles[0];
  }

  function recordAnswer(puzzleId, isCorrect) {
    state.queue = state.queue.filter((id) => id !== puzzleId);
    state.totalAnswered += 1;
    if (isCorrect) {
      state.totalCorrect += 1;
      state.wrongIds = state.wrongIds.filter((id) => id !== puzzleId);
    } else if (!state.wrongIds.includes(puzzleId)) {
      state.wrongIds.push(puzzleId);
    }
    refillQueueIfEmpty();
    saveState();
  }

  function syncAndReset(newPuzzles = null) {
    if (Array.isArray(newPuzzles) && newPuzzles.length > 0) {
      puzzleMap.clear();
      allIds.length = 0;
      for (const p of newPuzzles) {
        puzzleMap.set(p.id, p);
        allIds.push(p.id);
      }
    }
    state = {
      queue: shuffleIds(allIds),
      wrongIds: [],
      totalAnswered: 0,
      totalCorrect: 0
    };
    saveState();
    return nextPuzzle();
  }

  function getStats() {
    return {
      remainingInCycle: state.queue.length,
      totalPool: allIds.length,
      wrongCount: state.wrongIds.length,
      totalAnswered: state.totalAnswered,
      totalCorrect: state.totalCorrect
    };
  }

  return {
    nextPuzzle,
    recordAnswer,
    syncAndReset,
    getStats
  };
}

