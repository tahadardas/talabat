import Database from "better-sqlite3";

const databasePath = "C:\\Users\\BIG\\AppData\\Roaming\\ready-mix-desktop\\ready_mix.sqlite";
console.log(`Connecting to database: ${databasePath}`);

const sqlite = new Database(databasePath);
try {
  const count = sqlite.prepare("SELECT COUNT(*) as cnt FROM orders").get() as any;
  console.log("Total orders count in DB:", count.cnt);

  const lastOrders = sqlite.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 5").all();
  console.log("Last 5 orders:", JSON.stringify(lastOrders, null, 2));

} finally {
  sqlite.close();
}
