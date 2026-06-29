import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { requireAuth, AuthRequest } from "./src/middleware/auth.ts";
import { db } from "./src/db/index.ts";
import { users, bookmarks, articles } from "./src/db/schema.ts";
import { eq, and } from "drizzle-orm";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  
  // Get/Create current user
  app.post("/api/users/sync", requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user) return res.status(401).json({ error: "Unauthorized" });
      const { uid, email, name } = req.user;
      
      const result = await db.insert(users)
        .values({ email: email || '', passwordHash: '', name: name || 'User' })
        .onConflictDoUpdate({
          target: users.email,
          set: { name: name || 'User' },
        })
        .returning();
      
      res.json(result[0]);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to sync user" });
    }
  });

  // Bookmarks
  app.get("/api/bookmarks", requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user) return res.status(401).json({ error: "Unauthorized" });
      const userRecord = await db.select().from(users).where(eq(users.email, req.user.email || '')).limit(1);
      if (!userRecord.length) return res.status(404).json({ error: "User not found" });

      const userBookmarks = await db.select().from(bookmarks).where(eq(bookmarks.userId, userRecord[0].id));
      res.json(userBookmarks);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to fetch bookmarks" });
    }
  });

  app.post("/api/bookmarks", requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user) return res.status(401).json({ error: "Unauthorized" });
      const { surahNumber, ayahNumber, notes } = req.body;
      
      const userRecord = await db.select().from(users).where(eq(users.email, req.user.email || '')).limit(1);
      if (!userRecord.length) return res.status(404).json({ error: "User not found" });

      const newBookmark = await db.insert(bookmarks).values({
        userId: userRecord[0].id,
        surahNumber,
        ayahNumber,
        notes
      }).returning();
      
      res.json(newBookmark[0]);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to add bookmark" });
    }
  });

  app.delete("/api/bookmarks/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user) return res.status(401).json({ error: "Unauthorized" });
      const { id } = req.params;
      await db.delete(bookmarks).where(eq(bookmarks.id, parseInt(id)));
      res.json({ success: true });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to delete bookmark" });
    }
  });

  // Articles (Public)
  app.get("/api/articles", async (req, res) => {
    try {
      const allArticles = await db.select().from(articles).where(eq(articles.published, true));
      res.json(allArticles);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to fetch articles" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
