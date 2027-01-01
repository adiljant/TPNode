export async function up(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tp_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT,
      create_time TEXT
    )
  `);
}

export async function down(db) {
  await db.execute(`DROP TABLE IF EXISTS tp_notes`);
}
