require("dotenv").config();

// Runtime schema initialization lives in src/db.js. Keep this command as the
// single supported database bootstrap entrypoint instead of maintaining a
// second, incompatible schema here.
const db = require("./src/db");

async function setup() {
  await db.query("SELECT 1");
  console.log("Database setup complete.");
  await db.end();
}

setup().catch((error) => {
  console.error("Database setup failed:", error.message);
  process.exitCode = 1;
});
