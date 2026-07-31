import { Router } from "express";
import { query } from "../cosmos.js";
import { presentPlan } from "../present.js";

const router = Router();

/** GET /api/plans?currency=USD — pricing tiers priced in the requested currency. */
router.get("/", async (req, res, next) => {
  try {
    // `order` is a reserved word in the Cosmos SQL dialect — index it instead.
    const plans = await query("plans", { query: 'SELECT * FROM c ORDER BY c["order"]' });
    res.json(await Promise.all(plans.map((p) => presentPlan(p, req.query.currency))));
  } catch (err) {
    next(err);
  }
});

export default router;
