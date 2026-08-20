import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";

const UPLOADS_DIR = path.resolve(process.env.UPLOADS_DIR || "./data/uploads");

function extFromMime(mimetype) {
  const map = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  return map[mimetype] || "bin";
}

export async function salvarArquivo({ buffer, mimetype, pasta }) {
  const dir = path.join(UPLOADS_DIR, pasta);
  await fsp.mkdir(dir, { recursive: true });
  const nomeArquivo = `${crypto.randomUUID()}.${extFromMime(mimetype)}`;
  const relPath = path.join(pasta, nomeArquivo).replace(/\\/g, "/");
  await fsp.writeFile(path.join(UPLOADS_DIR, relPath), buffer);
  return { path: relPath };
}

export function caminhoAbsoluto(relPath) {
  const resolved = path.resolve(UPLOADS_DIR, relPath);
  if (!resolved.startsWith(UPLOADS_DIR)) {
    throw new Error("Caminho de arquivo inválido.");
  }
  return resolved;
}

export function obterStream(relPath) {
  return fs.createReadStream(caminhoAbsoluto(relPath));
}

export async function statArquivo(relPath) {
  return fsp.stat(caminhoAbsoluto(relPath));
}

export async function excluirArquivo(relPath) {
  await fsp.rm(caminhoAbsoluto(relPath), { force: true });
}

const MIME_POR_EXT = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

export async function lerComoDataUrl(relPath) {
  const buffer = await fsp.readFile(caminhoAbsoluto(relPath));
  const ext = relPath.split(".").pop()?.toLowerCase();
  const mime = MIME_POR_EXT[ext] || "image/jpeg";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}
