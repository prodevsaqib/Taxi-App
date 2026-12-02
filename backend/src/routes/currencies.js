import { Router } from "express";
import { requirePlatformAdmin } from "../auth.js";
import { config } from "../config.js";
import { query } from "../cosmos.js";
import { loadCurrencies, saveCurrency } from "../currency.js";

const router = Router();

/** GET /api/currencies — every currency the system can quote and report in. */
router.get("/", async (req, res, next) => {
  try {
    const includeInactive = req.query.all === "true";
    const list = includeInactive
      ? await query("currencies", { query: "SELECT * FROM c ORDER BY c.code" })
      : await loadCurrencies({ force: true });
    res.json({
      baseCurrency: config.baseCurrency,
      currencies: list.map(({ _rid, _self, _etag, _attachments, _ts, ...c }) => c),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/currencies/:code — add a currency or update its rate.
 * Body: { name, symbol, decimals, rateToBase, active }
 */
router.put("/:code", requirePlatformAdmin, async (req, res, next) => {
  try {
    const code = String(req.params.code).toUpperCase();
    const { name, symbol, decimals, rateToBase, active } = req.body || {};
    if (!(Number(rateToBase) > 0)) {
      return res.status(400).json({ error: "rateToBase must be a positive number" });
    }
    if (code === config.baseCurrency && Number(rateToBase) !== 1) {
      return res.status(400).json({ error: `${code} is the base currency; its rate must be 1` });
    }
    const saved = await saveCurrency({
      code,
      name: name || code,
      symbol: symbol || code + " ",
      decimals: Number.isFinite(Number(decimals)) ? Number(decimals) : 2,
      rateToBase: Number(rateToBase),
      active: active !== false,
      isBase: code === config.baseCurrency,
    });
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

export default router;
