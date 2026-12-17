// ============================================================
// src/routes/live.routes.js
// ============================================================
import { Router } from 'express';
import { getMatchesByDate, getMatchDetail, getCompetitions } from '../controllers/live.controller.js';

const router = Router();

// GET /api/live/matches?date=YYYY-MM-DD
router.get('/matches', getMatchesByDate);

// GET /api/live/match/:id?understat_id=26893
router.get('/match/:id', getMatchDetail);

// GET /api/live/competitions
router.get('/competitions', getCompetitions);

export default router;
