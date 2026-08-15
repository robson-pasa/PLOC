import { Router } from "express";
import { obterStream, statArquivo } from "../storage/index.js";

const MIME_POR_EXT = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

const router = Router();

router.get(/^\/(.+)$/, async (req, res) => {
  const relPath = decodeURIComponent(req.params[0]);
  const ext = relPath.split(".").pop()?.toLowerCase();
  const mime = MIME_POR_EXT[ext] || "application/octet-stream";

  try {
    await statArquivo(relPath);
  } catch {
    return res.status(404).end();
  }

  res.setHeader("Content-Type", mime);
  res.setHeader("Cache-Control", "public, max-age=86400");
  const stream = obterStream(relPath);
  stream.on("error", () => res.status(404).end());
  stream.pipe(res);
});

export default router;
