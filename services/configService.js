const connectDB = require("../config/db");

// Doc IDs that are safe to expose to the client app in one bulk call.
// api_keys is intentionally excluded and has no path to reach the client -
// see getSecretConfig() below, which is for server-side use only.
const PUBLIC_CONFIG_KEYS = [
    "ads",
    "app_settings",
    "cache_control",
    "about",
    "privacy_policy",
    "terms_of_service"
];

/**
 * Get every public config doc in one call - this is what your app's
 * startup/config-sync screen should hit. api_keys is never included here,
 * by construction (it's not in PUBLIC_CONFIG_KEYS), not by a runtime filter -
 * so there's no risk of it leaking if someone adds a new secret doc later
 * and forgets to filter it out.
 */
const getPublicConfig = async () => {
    const db = await connectDB();

    const docs = await db.collection("config")
        .find({ _id: { $in: PUBLIC_CONFIG_KEYS } })
        .toArray();

    // Reshape from an array of {_id, ...fields} into { ads: {...}, app_settings: {...}, ... }
    // so the client can do config.app_settings.isAdsEnabled directly.
    const result = {};
    docs.forEach((doc) => {
        const { _id, ...fields } = doc;
        result[_id] = fields;
    });

    return result;
};

/**
 * Get a single public config doc by key (e.g. "app_settings").
 * Throws if the requested key isn't in the public allowlist - this is the
 * guard that stops someone calling GET /config/api_keys and getting secrets back.
 */
const getPublicConfigByKey = async (key) => {
    if (!PUBLIC_CONFIG_KEYS.includes(key)) {
        throw new Error(`"${key}" is not a public config key`);
    }

    const db = await connectDB();
    return db.collection("config").findOne({ _id: key });
};

/**
 * SERVER-SIDE ONLY. Never expose this through any route. Used internally
 * when your backend itself needs to call Gemini on the app's behalf
 * (e.g. an image-generation endpoint) - the key never goes near the client.
 */
const getSecretConfig = async (key) => {
    const db = await connectDB();
    return db.collection("config").findOne({ _id: key });
};

/**
 * Pick one Gemini key from the pool (simple round-robin by array rotation),
 * for basic key-rotation/load-distribution across multiple keys.
 * Server-side only - called from your own AI-proxy endpoint, never from a
 * route that returns its result directly to the client.
 */
const getNextGeminiApiKey = async () => {
    const config = await getSecretConfig("api_keys");
    const keys = config?.gemini_api_keys || [];
    if (keys.length === 0) throw new Error("No Gemini API keys configured");

    // naive rotation: random pick. Swap for a real round-robin/least-used
    // strategy later if you want smarter load distribution.
    return keys[Math.floor(Math.random() * keys.length)];
};

/**
 * Update a config doc (admin only - should be gated behind admin auth
 * once you add it). Upserts so a doc can be created if it doesn't exist yet.
 */
const updateConfig = async (key, fields) => {
    const db = await connectDB();

    await db.collection("config").updateOne(
        { _id: key },
        { $set: { ...fields, updatedAt: new Date() } },
        { upsert: true }
    );

    return db.collection("config").findOne({ _id: key });
};

/**
 * Atomically get-and-increment the prompt counter, for generating the next
 * sequential prompt ID (e.g. "prompt_1267"). $inc is safe under concurrent
 * requests - two admins creating prompts at the same time won't collide.
 */
const getNextPromptId = async () => {
    const db = await connectDB();

    const result = await db.collection("config").findOneAndUpdate(
        { _id: "prompt_counter" },
        { $inc: { lastPromptId: 1 }, $set: { updatedAt: new Date() } },
        { returnDocument: "after", upsert: true }
    );

    const updated = result.value !== undefined ? result.value : result;
    return `prompt_${updated.lastPromptId}`;
};

module.exports = {
    getPublicConfig,
    getPublicConfigByKey,
    getSecretConfig,
    getNextGeminiApiKey,
    updateConfig,
    getNextPromptId
};