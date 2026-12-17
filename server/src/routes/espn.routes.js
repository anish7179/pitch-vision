// ═══════════════════════════════════════════════════════════════
// src/routes/espn.routes.js — ESPN Proxy Routes
// ═══════════════════════════════════════════════════════════════
// Exposes ESPN unofficial API data through our backend, with
// caching and normalization handled by espn.service.js.
//
// Route map:
//   GET /api/espn/teams/:league           → All teams with logos
//   GET /api/espn/roster/:league/:teamId  → Current squad roster
//   GET /api/espn/scoreboard/:league      → Today's / live scores
//   GET /api/espn/standings/:league       → League table
// ═══════════════════════════════════════════════════════════════

import { Router } from 'express';
import {
  getEspnTeams,
  getEspnRoster,
  getEspnScoreboard,
  getEspnStandings,
} from '../utils/espn.service.js';

const router = Router();

// ── Teams ────────────────────────────────────────────────────
router.get('/teams/:league', async (req, res) => {
  try {
    const teams = await getEspnTeams(req.params.league);
    res.json({ success: true, data: teams, meta: { source: 'espn' } });
  } catch (err) {
    console.error('ESPN teams error:', err.message);
    res.status(502).json({ success: false, error: { message: `ESPN API error: ${err.message}` } });
  }
});

// ── Team Roster ──────────────────────────────────────────────
router.get('/roster/:league/:teamId', async (req, res) => {
  try {
    const data = await getEspnRoster(req.params.league, req.params.teamId);
    res.json({ success: true, data, meta: { source: 'espn' } });
  } catch (err) {
    console.error('ESPN roster error:', err.message);
    res.status(502).json({ success: false, error: { message: `ESPN API error: ${err.message}` } });
  }
});

// ── Scoreboard ───────────────────────────────────────────────
router.get('/scoreboard/:league', async (req, res) => {
  try {
    const { date } = req.query; // Optional: ?date=20260901
    const data = await getEspnScoreboard(req.params.league, date);
    res.json({ success: true, data, meta: { source: 'espn' } });
  } catch (err) {
    console.error('ESPN scoreboard error:', err.message);
    res.status(502).json({ success: false, error: { message: `ESPN API error: ${err.message}` } });
  }
});

// ── Standings ────────────────────────────────────────────────
router.get('/standings/:league', async (req, res) => {
  try {
    const data = await getEspnStandings(req.params.league);
    res.json({ success: true, data, meta: { source: 'espn' } });
  } catch (err) {
    console.error('ESPN standings error:', err.message);
    res.status(502).json({ success: false, error: { message: `ESPN API error: ${err.message}` } });
  }
});

export default router;
