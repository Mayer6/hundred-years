CREATE TABLE evidence (
  week INTEGER NOT NULL,
  kind INTEGER NOT NULL CHECK(kind BETWEEN 0 AND 3),
  a INTEGER NOT NULL, b INTEGER NOT NULL, c INTEGER NOT NULL,
  d INTEGER NOT NULL, e INTEGER NOT NULL,
  n INTEGER NOT NULL CHECK(n BETWEEN 1 AND 1000000),
  PRIMARY KEY(week,kind,a,b,c,d,e)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE permits (
  token TEXT PRIMARY KEY NOT NULL,
  slot INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0 CHECK(used IN (0,1))
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX permits_age ON permits(slot);
--> statement-breakpoint
CREATE TABLE lockout (
  slot INTEGER PRIMARY KEY NOT NULL, total INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE weight_cache (
  id INTEGER PRIMARY KEY NOT NULL,
  computed INTEGER NOT NULL,
  content TEXT NOT NULL
);
