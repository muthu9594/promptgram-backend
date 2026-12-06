const configService = require("../services/configService");

/**
 * GET /config
 * Returns every public config doc in one call (ads, app_settings,
 * cache_control, about, privacy_policy, terms_of_service).
 * api_keys is structurally excluded - see PUBLIC_CONFIG_KEYS in the service.
 */
const getPublicConfig = async (req, res) => {
    try {
        const result = await configService.getPublicConfig();

        res.status(200).json({
            success: true,
            result
        });
    } catch (error) {
        console.error("Get public config error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch config",
            error: error.message
        });
    }
};

/**
 * GET /config/:key
 * Returns a single public config doc (e.g. /config/app_settings).
 * Rejects any key not in the public allowlist - api_keys will always 403 here.
 */
const getPublicConfigByKey = async (req, res) => {
    try {
        const { key } = req.params;
        const result = await configService.getPublicConfigByKey(key);

        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Config not found"
            });
        }

        res.status(200).json({
            success: true,
            result
        });
    } catch (error) {
        // getPublicConfigByKey throws for non-allowlisted keys - treat that as 403, not 500
        const isBlocked = error.message.includes("not a public config key");

        res.status(isBlocked ? 403 : 500).json({
            success: false,
            message: isBlocked ? "This config key is not publicly accessible" : "Failed to fetch config",
            error: error.message
        });
    }
};

/**
 * PATCH /config/:key
 * Admin-only. IMPORTANT: this route MUST be protected by admin auth
 * middleware before going anywhere near production - as written, anyone
 * who finds this endpoint could rewrite your ad unit IDs, pricing, or
 * terms of service text. This is intentionally NOT wired to update
 * api_keys - manage those directly in your database/admin tooling, not
 * through a general-purpose HTTP PATCH.
 */
const updateConfig = async (req, res) => {
    try {
        const { key } = req.params;

        if (key === "api_keys") {
            return res.status(403).json({
                success: false,
                message: "API keys cannot be updated through this endpoint"
            });
        }

        const result = await configService.updateConfig(key, req.body);

        res.status(200).json({
            success: true,
            message: "Config updated successfully",
            result
        });
    } catch (error) {
        console.error("Update config error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update config",
            error: error.message
        });
    }
};

module.exports = {
    getPublicConfig,
    getPublicConfigByKey,
    updateConfig
};