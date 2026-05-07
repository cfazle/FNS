
// envLoader.js
const dotenv = require("dotenv");
const fs = require("fs");
const path = require("path");

function loadEnv(env = "staging") {
  const envFile = path.resolve(__dirname, ".env");
  if (!fs.existsSync(envFile)) {
    throw new Error(`Env file ${envFile} not found`);
  }

  dotenv.config({ path: envFile });

  if (env === "staging") {
    return {
      NMS_API_URL: process.env.NMS_API_STAGING_URL,
      NMS_API_KEY: process.env.NMS_API_STAGING_KEY,
      NMS_API_SECRET: process.env.NMS_API_STAGING_SECRET,
    };
  } else if (env === "prod") {
    return {
      NMS_API_URL: process.env.NMS_API_PROD_URL,
      NMS_API_KEY: process.env.NMS_API_PROD_KEY,
      NMS_API_SECRET: process.env.NMS_API_PROD_SECRET,
    };
  } else {
    throw new Error(`Unknown ENV value: ${env}`);
  }
}

module.exports = { loadEnv };

