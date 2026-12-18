// Gera os PNGs do PWA a partir de public/icon.svg (o repositório guarda só o SVG).
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const svgPath = path.join(root, "public", "icon.svg");
const outDir = path.join(root, "public", "icons");
await mkdir(outDir, { recursive: true });

await sharp(svgPath).resize(192, 192).png().toFile(path.join(outDir, "icon-192.png"));
await sharp(svgPath).resize(512, 512).png().toFile(path.join(outDir, "icon-512.png"));
await sharp(svgPath).resize(180, 180).png().toFile(path.join(outDir, "apple-touch-icon.png"));

// Maskable: ícone menor, com respiro, sobre o fundo areia.
const inner = await sharp(svgPath).resize(400, 400).png().toBuffer();
await sharp({
  create: { width: 512, height: 512, channels: 4, background: { r: 244, g: 238, b: 227, alpha: 1 } },
})
  .composite([{ input: inner, gravity: "center" }])
  .png()
  .toFile(path.join(outDir, "icon-maskable-512.png"));

console.log("Ícones gerados em public/icons/");
