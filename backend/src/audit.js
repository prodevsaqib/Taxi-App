import { randomUUID } from "node:crypto";
import { container, query } from "./cosmos.js";

/**
 * Append-only audit trail: who did what, when, from where. UK GDPR expects an
 * operator to be able to show who accessed or changed personal data, and PHV
 * licensing officers ask for booking and dispatch history.
 */
export async function audit(req, action, data = {}) {
  const companyId = req.auth?.companyId || data.companyId || "platform";
  try {
    await container("audit").items.create({
      id: randomUUID(),
      companyId,
      at: new Date().toISOString(),
      action,
      actor: req.auth
        ? { kind: req.auth.kind, userId: req.auth.userId || null, driverId: req.auth.driverId || null, role: req.auth.role || null }
        : { kind: req.adminActor ? "platform-admin" : "anonymous" },
      ip: String(req.get?.("x-forwarded-for") || req.ip || "").split(",")[0].replace(/:\d+$/, "") || null,
      data,
    });
  } catch (err) {
    // Auditing must never break the action itself.
    console.error(`audit ${action} failed:`, err.message);
  }
}

export async function auditLog(companyId, { limit = 200, action } = {}) {
  let sql = "SELECT TOP @limit * FROM c WHERE c.companyId = @companyId";
  const parameters = [
    { name: "@companyId", value: companyId },
    { name: "@limit", value: Math.min(1000, Number(limit) || 200) },
  ];
  if (action) {
    sql += " AND STARTSWITH(c.action, @action)";
    parameters.push({ name: "@action", value: action });
  }
  sql += " ORDER BY c.at DESC";
  const rows = await query("audit", { query: sql, parameters });
  return rows.map(({ _rid, _self, _etag, _attachments, _ts, ...r }) => r);
}
