#!/usr/bin/env node
// One-off processor for John's Jul 2026 "Updated Gallery Images" drop.
// Handles HEIC via macOS `sips`, PNG/JPG via sharp; resizes to 1600px @ q82.
// SEO-renames with rotating local keywords across CdA / Hayden / Post Falls / Rathdrum / North Idaho.

import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);

const SRC_DIR = '/Users/aaronbareither/Code/accelmediaads/Integrity Hardwood/Updated Gallery Images';
const SITE = '/Users/aaronbareither/Code/accelmediaads/Integrity Hardwood/files/integrity-hardwood-site';
const GALLERY_OUT = path.join(SITE, 'public/gallery');
const HEIC_TMP = '/tmp/integrity-heic-tmp';

const MAX_WIDTH = 1600;
const QUALITY = 82;

const LOCATIONS = ['coeur-dalene', 'hayden', 'post-falls', 'rathdrum', 'north-idaho'];
const LOC_LABEL = {
  'coeur-dalene': "Coeur d’Alene, Idaho",
  'hayden': "Hayden, Idaho",
  'post-falls': "Post Falls, Idaho",
  'rathdrum': "Rathdrum, Idaho",
  'north-idaho': "North Idaho",
};

async function heicToJpegBuffer(heicPath) {
  await fs.mkdir(HEIC_TMP, { recursive: true });
  const out = path.join(HEIC_TMP, path.basename(heicPath).replace(/\.\w+$/, '.jpg'));
  await execFileP('sips', ['-s', 'format', 'jpeg', heicPath, '--out', out]);
  const buf = await fs.readFile(out);
  await fs.unlink(out).catch(() => {});
  return buf;
}

async function readSource(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.heic') return heicToJpegBuffer(file);
  return fs.readFile(file);
}

async function processOne(srcFile, outSlug) {
  const buf = await readSource(srcFile);
  const dst = path.join(GALLERY_OUT, `${outSlug}.jpg`);
  await sharp(buf)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toFile(dst);
  const stat = await fs.stat(dst);
  return { slug: outSlug, bytes: stat.size };
}

async function main() {
  await fs.mkdir(GALLERY_OUT, { recursive: true });

  const entries = await fs.readdir(SRC_DIR);
  const files = entries
    .filter((f) => /\.(heic|png|jpe?g)$/i.test(f))
    .map((f) => path.join(SRC_DIR, f))
    .sort();

  console.log(`Processing ${files.length} files from Updated Gallery Images...`);

  const results = [];
  const galleryEntries = [];

  for (let i = 0; i < files.length; i++) {
    const src = files[i];
    const num = String(i + 1).padStart(2, '0');
    const loc = LOCATIONS[i % LOCATIONS.length];
    const slug = `integrity-hardwood-floor-project-${num}-${loc}`;
    const locLabel = LOC_LABEL[loc];
    const alt = `Custom hardwood floor project by Integrity Hardwood LLC, ${locLabel}`;
    try {
      const r = await processOne(src, slug);
      results.push(r);
      galleryEntries.push({
        src: `/gallery/${slug}.jpg`,
        alt,
        category: 'installation', // best default catch-all; Aaron/John can recategorize per photo later
      });
      if ((i + 1) % 10 === 0) console.log(`  ${i + 1}/${files.length} done`);
    } catch (e) {
      console.error(`FAILED ${path.basename(src)}: ${e.message}`);
    }
  }

  const totalBytes = results.reduce((a, b) => a + b.bytes, 0);
  console.log(`\n${results.length} processed, ${(totalBytes / 1024 / 1024).toFixed(1)}MB total`);
  console.log(`Avg per file: ${Math.round(totalBytes / results.length / 1024)}KB`);

  const dataPath = '/tmp/updated-gallery-data.json';
  await fs.writeFile(dataPath, JSON.stringify(galleryEntries, null, 2));
  console.log(`\nGallery entries written to ${dataPath}`);

  // Cleanup HEIC tmp
  await fs.rm(HEIC_TMP, { recursive: true, force: true }).catch(() => {});
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
