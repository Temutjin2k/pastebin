import express from "express";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";

const app = express();
const prisma = new PrismaClient();
app.use(express.json());

const CreateNoteSchema = z.object({
  text: z.string().min(1).max(10_000),
  ttlSeconds: z.number().int().positive().max(60 * 60 * 24).optional(), // до суток
});

// POST /notes — создать
app.post("/notes", async (req, res) => {
  const parsed = CreateNoteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.treeifyError(parsed.error) });

  const { text, ttlSeconds } = parsed.data;
  const expiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000) : null;

  const note = await prisma.note.create({ data: { text, expiresAt } });
  res.status(201).json({ id: note.id });
});

// GET /notes/:id — получить (и удалить, если просрочена)
app.get("/notes/:id", async (req, res) => {
  const note = await prisma.note.findUnique({ where: { id: req.params.id } });
  if (!note) return res.status(404).json({ error: "Not found" });

  if (note.expiresAt && note.expiresAt.getTime() <= Date.now()) {
    await prisma.note.delete({ where: { id: note.id } });
    return res.status(404).json({ error: "Expired" });
  }
  res.json({ text: note.text, expiresAt: note.expiresAt });
});

// Фоновая чистка раз в минуту
setInterval(async () => {
  await prisma.note.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}, 60_000);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`HTTP on http://localhost:${PORT}`));
