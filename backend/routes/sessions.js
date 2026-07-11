// ✏️ WRITE YOUR CODE IN THIS FILE.
// Create the 4 routes described below. Right now this file has NO routes —
// the frontend will get 404s until you write them.
//
// A session looks like this:
//   { id, playerName, elapsedMinutes, status: "active" | "completed", badges: [] }
//
// Badge rules (the SERVER gives badges automatically as time passes):
//   30 game minutes  -> "Bronze"
//   50 game minutes  -> "Silver"
//   70 game minutes  -> "Gold" (last one, nothing after this)
//
// Remember: 1 real second = 1 game minute.
//
// Tips:
//   - Active sessions stay in memory. Only completed sessions are saved to data.json.
//   - Keep each session's timer in a Map (id -> timer), so you can stop it later.
//   - Use >= for badge checks, not ===. If you use ===, badges will be skipped
//     when Add Time jumps over a number (example: 25 -> 75).
//   - data.json may be missing or empty. Your read code should not crash on that.

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto'); // crypto.randomUUID() gives you a unique id

const router = express.Router();
const DATA_FILE = path.join(__dirname, '..', 'data.json');

// ---------------------------------------------------------------
// SESSION MANAGEMENT — uncomment this code to use it.
// ---------------------------------------------------------------
const activeSessions = new Map(); // id -> session object
const timers = new Map();         // id -> timer (returned by setInterval)

// ---------------------------------------------------------------
// BADGE THRESHOLDS — uncomment this code to use it.
// ---------------------------------------------------------------
const BADGE_THRESHOLDS = [
  { minutes: 30, badge: 'Bronze' },
  { minutes: 50, badge: 'Silver' },
  { minutes: 70, badge: 'Gold' },
];

// Helper helper function to update badges
function checkBadges(session) {
  BADGE_THRESHOLDS.forEach((t) => {
    if (session.elapsedMinutes >= t.minutes && !session.badges.includes(t.badge)) {
      session.badges.push(t.badge);
    }
  });
}

// Helper function to read completed sessions
function getCompletedSessions() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const fileContent = fs.readFileSync(DATA_FILE, 'utf8');
      return fileContent ? JSON.parse(fileContent) : [];
    } catch (err) {
      return [];
    }
  }
  return [];
}

// Helper function to save completed sessions
function saveCompletedSessions(sessions) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(sessions, null, 2), 'utf8');
}

// ---------------------------------------------------------------
// 1. Create a POST route called "start"  (POST /sessions/start)
// ---------------------------------------------------------------
router.post('/start', (req, res) => {
  const { playerName } = req.body;
  if (!playerName || !playerName.trim()) {
    return res.status(400).json({ error: 'Player name is required' });
  }

  const id = crypto.randomUUID();
  const session = {
    id,
    playerName: playerName.trim(),
    elapsedMinutes: 0,
    status: 'active',
    badges: []
  };

  activeSessions.set(id, session);

  // Set up timer (1 real second = 1 game minute)
  const timer = setInterval(() => {
    session.elapsedMinutes += 1;
    checkBadges(session);
  }, 1000);

  timers.set(id, timer);

  return res.status(201).json(session);
});

// ---------------------------------------------------------------
// 2. Create a POST route called ":id/stop"  (POST /sessions/:id/stop)
// ---------------------------------------------------------------
router.post('/:id/stop', (req, res) => {
  const { id } = req.params;
  const session = activeSessions.get(id);
  if (!session) {
    return res.status(404).json({ error: 'Active session not found' });
  }

  // Stop the timer
  const timer = timers.get(id);
  if (timer) {
    clearInterval(timer);
    timers.delete(id);
  }

  // Complete session and save to persistence
  session.status = 'completed';
  
  const completed = getCompletedSessions();
  completed.push(session);
  saveCompletedSessions(completed);

  // Remove from active memory
  activeSessions.delete(id);

  return res.json(session);
});

// ---------------------------------------------------------------
// 3. Create a POST route called ":id/add-time"  (POST /sessions/:id/add-time)
// ---------------------------------------------------------------
router.post('/:id/add-time', (req, res) => {
  const { id } = req.params;
  const { minutes } = req.body;

  const session = activeSessions.get(id);
  if (!session) {
    // If it's a completed session, send back an error.
    const completed = getCompletedSessions();
    const isCompleted = completed.some(s => s.id === id);
    if (isCompleted) {
      return res.status(400).json({ error: 'Cannot add time to a completed session' });
    }
    return res.status(404).json({ error: 'Active session not found' });
  }

  const addMin = parseInt(minutes, 10);
  if (isNaN(addMin) || addMin <= 0) {
    return res.status(400).json({ error: 'Minutes must be a positive integer' });
  }

  // Fast forward in one jump and update badges
  session.elapsedMinutes += addMin;
  checkBadges(session);

  return res.json(session);
});

// ---------------------------------------------------------------
// 4. Create a GET route on "/"  (GET /sessions)
// ---------------------------------------------------------------
router.get('/', (req, res) => {
  const activeList = Array.from(activeSessions.values());
  const completedList = getCompletedSessions();
  return res.json([...activeList, ...completedList]);
});

module.exports = router;
