import { CosmosClient } from "@azure/cosmos";
import { config, isEmulator } from "./config.js";

/**
 * Container layout. Every operational container is partitioned by companyId so a
 * fleet operator's rows live together and cross-partition fan-out stays rare.
 */
export const CONTAINERS = {
  companies: { id: "companies", partitionKey: "/id" },
  drivers: { id: "drivers", partitionKey: "/companyId" },
  bookings: { id: "bookings", partitionKey: "/companyId" },
  currencies: { id: "currencies", partitionKey: "/code" },
  users: { id: "users", partitionKey: "/companyId" },
  // Low-volume per-company records share one container, told apart by `type`,
  // so the database stays well inside Cosmos's container and RU limits.
  records: { id: "records", partitionKey: "/companyId" },
};

/** Logical collections stored in the shared `records` container. */
const LOGICAL = { accounts: "account", invoices: "invoice", messages: "message", audit: "audit", payments: "payment", passengers: "passenger" };

/**
 * Wraps the shared container so callers use a logical name (container("accounts"))
 * and never see the `type` discriminator: writes add it, reads check it.
 */
function logicalContainer(name) {
  const type = LOGICAL[name];
  const physical = () => container("records");
  return {
    items: {
      create: (doc) => physical().items.create({ ...doc, type }),
      upsert: (doc) => physical().items.upsert({ ...doc, type }),
      query: (spec, options) => physical().items.query(scopeQuery(spec, type), options),
    },
    item: (id, pk) => {
      const item = physical().item(id, pk);
      return {
        read: async () => {
          const r = await item.read();
          return r.resource && r.resource.type !== type ? { ...r, resource: undefined } : r;
        },
        delete: () => item.delete(),
      };
    },
  };
}

/** Adds `c.type = @__type` to a query on a logical collection. */
function scopeQuery(spec, type) {
  const s = typeof spec === "string" ? { query: spec, parameters: [] } : spec;
  const sql = /\bWHERE\b/i.test(s.query)
    ? s.query.replace(/\bWHERE\b/i, "WHERE c.type = @__type AND")
    : s.query.replace(/\bFROM c\b/i, "FROM c WHERE c.type = @__type");
  return { query: sql, parameters: [...(s.parameters || []), { name: "@__type", value: type }] };
}

export const client = new CosmosClient({
  endpoint: config.cosmos.endpoint,
  key: config.cosmos.key,
});

let databaseRef = null;
const containerRefs = {};

/** What initCosmos() is doing right now, and how it last failed. Shown on /api/health. */
export const initState = { stage: "not started", error: null };

/** Fails a Cosmos call that hangs instead of letting start-up stall silently. */
function withTimeout(promise, label, ms = 60_000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Creates the database and every container if they do not exist yet. */
export async function initCosmos() {
  try {
    initState.stage = `database ${config.cosmos.database}`;
    const { database } = await withTimeout(
      client.databases.createIfNotExists({
        id: config.cosmos.database,
        ...(config.cosmos.databaseThroughput > 0 && { throughput: config.cosmos.databaseThroughput }),
      }),
      initState.stage,
    );
    databaseRef = database;

    for (const spec of Object.values(CONTAINERS)) {
      initState.stage = `container ${spec.id}`;
      const { container } = await withTimeout(
        database.containers.createIfNotExists({
          id: spec.id,
          partitionKey: { paths: [spec.partitionKey] },
        }),
        initState.stage,
      );
      containerRefs[spec.id] = container;
    }

    initState.stage = "ready";
    initState.error = null;
    return { database, containers: containerRefs };
  } catch (err) {
    initState.error = `${initState.stage}: ${err.code ? `[${err.code}] ` : ""}${err.message}`;
    if (/total throughput limit/i.test(err.message)) {
      // The database already exists without shared throughput, so every container
      // needs its own 400 RU/s. Recreating it lets the containers share one budget.
      initState.error =
        `Database "${config.cosmos.database}" was created without shared throughput, so each ` +
        `container needs its own RU/s and the account limit is reached. Delete the ` +
        `"${config.cosmos.database}" database in Data Explorer, then open /api/health: it is ` +
        `recreated with ${config.cosmos.databaseThroughput} RU/s shared by all containers. (${initState.error})`;
    }
    err.fromCosmosInit = true;
    throw err;
  }
}

/**
 * Database and container references are just names until a request is made, so
 * hand them out even before initCosmos() finishes. Requests served while the
 * API is still starting (after a deploy or an App Service restart) then work as
 * long as the containers already exist, instead of failing with "Unknown container".
 */
export function db() {
  return (databaseRef ??= client.database(config.cosmos.database));
}

export function container(name) {
  if (containerRefs[name]) return containerRefs[name];
  if (LOGICAL[name]) return (containerRefs[name] = logicalContainer(name));
  if (!CONTAINERS[name]) throw new Error(`Unknown container "${name}"`);
  return (containerRefs[name] = db().container(CONTAINERS[name].id));
}

/** Runs a parameterised SQL query and returns the resource array. */
export async function query(name, spec, options = {}) {
  const { resources } = await container(name).items.query(spec, options).fetchAll();
  return resources;
}

/** Reads a single item, returning null instead of throwing on 404. */
export async function readItem(name, id, partitionKey) {
  try {
    const { resource } = await container(name).item(id, partitionKey).read();
    return resource ?? null;
  } catch (err) {
    if (err.code === 404) return null;
    throw err;
  }
}

export async function upsert(name, doc) {
  const { resource } = await container(name).items.upsert(doc);
  return resource;
}

export function describeConnection() {
  return {
    endpoint: config.cosmos.endpoint,
    database: config.cosmos.database,
    emulator: isEmulator,
    containers: Object.values(CONTAINERS).map((c) => c.id),
  };
}
