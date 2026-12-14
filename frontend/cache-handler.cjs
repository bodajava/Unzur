/* eslint-disable @typescript-eslint/no-require-imports */
// "use cache" handler shared by every copy of the site.
//
// Hostinger runs more than one Next.js process. Each keeps its own in-memory
// cache, so a dashboard change (revalidateTag) used to refresh only the process
// that received it; the others served the old page until their timer ran out.
//
// Entries stay in each process's memory (Next's built-in LRU handler). Only
// the tag invalidations are shared, through Redis (Upstash REST):
//   updateTags  -> write the tag's stale/expired times to the hash `next:tags`
//   refreshTags -> read that hash (at most once a second) into Next's shared
//                  tags manifest, which both "use cache" and page caches check.
// Without UPSTASH_* env vars it behaves exactly like the built-in handler.
const { AsyncLocalStorage } = require("node:async_hooks");
const http = require("node:http");
const https = require("node:https");
const { createDefaultCacheHandler } = require("next/dist/server/lib/cache-handlers/default");
const { tagsManifest } = require("next/dist/server/lib/incremental-cache/tags-manifest.external");

// Hostinger runs multiple Next.js processes (lsnode); keep each worker's
// in-memory "use cache" LRU lean (16 MB) so workers stay well within RAM limits.
const base = createDefaultCacheHandler(16 * 1024 * 1024);
// Off during `next build`: there is one builder, nothing to coordinate.
const ENABLED = process.env.NEXT_PHASE !== "phase-production-build";
const REDIS_URL = ENABLED ? process.env.UPSTASH_REDIS_REST_URL : undefined;
const REDIS_TOKEN = ENABLED ? process.env.UPSTASH_REDIS_REST_TOKEN : undefined;
const HASH = "next:tags";
const SYNC_EVERY_MS = 1000;

/**
 * Runs a function outside the page or route being rendered. Next.js calls
 * refreshTags() in the middle of a prerender, where reading the clock
 * (Date.now) counts as "dynamic" and aborts it: /sitemap.xml could never
 * refresh, and returned a 500 whenever its old copy had expired (after an
 * hour, or after a dashboard edit). This file loads before any render, so the
 * context captured here belongs to none.
 */
const outsideRender = AsyncLocalStorage.snapshot();

let lastSync = 0;
let syncing = Promise.resolve();

/**
 * One Upstash REST command. Plain node:https on purpose: Next.js instruments
 * the global fetch while rendering, and a fetch from inside the cache handler
 * would be mixed into the page render.
 */
function redis(command) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let req;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      fn(val);
    };
    const hardTimer = setTimeout(() => {
      req?.destroy(new Error("redis hard timeout"));
      finish(reject, new Error("redis hard timeout"));
    }, 2000);
    hardTimer.unref?.();

    try {
      const target = new URL(REDIS_URL);
      const transport = target.protocol === "http:" ? http : https;
      const body = JSON.stringify(command);
      req = transport.request(
        target,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${REDIS_TOKEN}`,
            "content-type": "application/json",
            "content-length": Buffer.byteLength(body),
          },
          timeout: 1500,
        },
        (res) => {
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            if (data.length < 1024 * 1024) data += chunk;
          });
          res.on("error", (err) => finish(reject, err));
          res.on("aborted", () => finish(reject, new Error("redis response aborted")));
          res.on("end", () => {
            if (res.statusCode !== 200) return finish(reject, new Error(`redis ${res.statusCode}`));
            try {
              finish(resolve, JSON.parse(data).result);
            } catch (error) {
              finish(reject, error);
            }
          });
        },
      );
      req.on("timeout", () => req.destroy(new Error("redis timeout")));
      req.on("error", (err) => finish(reject, err));
      req.end(body);
    } catch (error) {
      finish(reject, error);
    }
  });
}

/** Keeps the newest stale/expired time per tag (another process may be ahead). */
function merge(tag, remote) {
  const local = tagsManifest.get(tag) || {};
  const merged = { ...local };
  for (const field of ["stale", "expired"]) {
    if (typeof remote[field] === "number" && remote[field] > (local[field] ?? 0)) merged[field] = remote[field];
  }
  tagsManifest.set(tag, merged);
}

/** Reads the shared invalidations, at most once a second. */
async function syncTags() {
  if (!REDIS_URL || !REDIS_TOKEN) return;
  const now = Date.now();
  if (now - lastSync < SYNC_EVERY_MS) return syncing;
  lastSync = now;
  syncing = (async () => {
    try {
      const flat = (await redis(["HGETALL", HASH])) || [];
      for (let i = 0; i < flat.length; i += 2) {
        try {
          merge(flat[i], JSON.parse(flat[i + 1]));
        } catch {
          /* skip a malformed value */
        }
      }
    } catch {
      /* Redis unreachable: keep serving with what this process knows */
    }
  })();
  return syncing;
}

module.exports = {
  get: (cacheKey, softTags) => base.get(cacheKey, softTags),
  set: (cacheKey, pendingEntry) => base.set(cacheKey, pendingEntry),
  getExpiration: (tags) => base.getExpiration(tags),

  refreshTags: () => outsideRender(syncTags),

  async updateTags(tags, durations) {
    await base.updateTags(tags, durations);
    if (!REDIS_URL || !REDIS_TOKEN || !tags.length) return;
    try {
      const args = ["HSET", HASH];
      for (const tag of tags) args.push(tag, JSON.stringify(tagsManifest.get(tag) || {}));
      await redis(args);
    } catch {
      /* the other processes will still refresh when their cache times out */
    }
  },
};
