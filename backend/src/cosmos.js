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
  plans: { id: "plans", partitionKey: "/id" },
};

export const client = new CosmosClient({
  endpoint: config.cosmos.endpoint,
  key: config.cosmos.key,
});

let databaseRef = null;
const containerRefs = {};

/** Creates the database and every container if they do not exist yet. */
export async function initCosmos() {
  const { database } = await client.databases.createIfNotExists({
    id: config.cosmos.database,
  });
  databaseRef = database;

  for (const spec of Object.values(CONTAINERS)) {
    const { container } = await database.containers.createIfNotExists({
      id: spec.id,
      partitionKey: { paths: [spec.partitionKey] },
    });
    containerRefs[spec.id] = container;
  }

  return { database, containers: containerRefs };
}

export function db() {
  if (!databaseRef) throw new Error("Cosmos not initialised — call initCosmos() first");
  return databaseRef;
}

export function container(name) {
  const ref = containerRefs[name];
  if (!ref) throw new Error(`Unknown container "${name}"`);
  return ref;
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
