const express = require("express");
const router = express.Router();

const {
    getPublicConfig,
    getPublicConfigByKey,
    updateConfig
} = require("../controllers/configController");

// TODO: wrap PATCH in admin-auth middleware before deploying - e.g.
// router.patch("/:key", requireAdmin, updateConfig);
router.get("/", getPublicConfig);
router.get("/:key", getPublicConfigByKey);
router.patch("/:key", updateConfig);

module.exports = router;