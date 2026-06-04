#!/usr/bin/env node
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = '/Users/aaronbareither/Code/accelmediaads/Integrity Hardwood';
const SRC_DIR = path.join(ROOT, 'gallery-analysis');
const SITE = path.join(ROOT, 'files/integrity-hardwood-site');
const GALLERY_OUT = path.join(SITE, 'public/gallery');
const PUBLIC_IMAGES = path.join(SITE, 'public/images');

const GALLERY_MAX_WIDTH = 1600;
const GALLERY_QUALITY = 82;
const HERO_MAX_WIDTH = 1920;
const HERO_QUALITY = 80;
const HERO_REENCODE_THRESHOLD_BYTES = 1_500_000;

// Curation: source filename stem (in gallery-analysis) → SEO slug, category, alt text.
// Locations rotate across CdA / Hayden / Post Falls / Rathdrum / North Idaho for local SEO breadth.
const GALLERY = [
  // ===== REFINISHING (~12) =====
  { src: '2A87BCF2-546F-4E25-AA7E-FC63CFA913C4', slug: 'refinished-red-oak-hardwood-floor-coeur-dalene', category: 'refinishing', alt: 'Refinished red oak hardwood floor with natural knots, Coeur d’Alene Idaho' },
  { src: '4BDF1B81-BDC6-4B80-83FC-4980E0CC64AC', slug: 'wide-room-red-oak-refinish-hayden-id', category: 'refinishing', alt: 'Wide open living room with newly refinished red oak hardwood floor, Hayden Idaho' },
  { src: '71EADEEB-27EE-4322-B667-FF98E63FD4AF', slug: 'dark-stained-hardwood-floor-refinish-post-falls', category: 'refinishing', alt: 'Dark stained hardwood floor refinish with dramatic lighting, Post Falls Idaho' },
  { src: 'E12F0D98-A8B6-40BB-B8A5-05204416D9EF', slug: 'red-oak-character-grain-refinish-rathdrum', category: 'refinishing', alt: 'Red oak hardwood with character knot detail after refinishing, Rathdrum Idaho' },
  { src: 'E3922E8D-3DCF-4EC2-9832-272584C2B359', slug: 'wet-finish-shine-hardwood-refinish-north-idaho', category: 'refinishing', alt: 'High-gloss wet finish on freshly refinished hardwood floor, North Idaho' },
  { src: 'BB3A2616', slug: 'staining-hardwood-floor-process-coeur-dalene', category: 'refinishing', alt: 'Craftsman in respirator pouring stain during hardwood floor refinish, Coeur d’Alene Idaho' },
  { src: 'BB3A2622', slug: 'buffer-applying-stain-half-floor-hayden', category: 'refinishing', alt: 'Floor buffer applying stain mid-process, half-coated transformation, Hayden Idaho' },
  { src: 'IMG_2988', slug: 'lagler-hummel-drum-sander-red-oak-post-falls', category: 'refinishing', alt: 'Lagler Hummel drum sander refinishing red oak hardwood floor, Post Falls Idaho' },
  { src: 'IMG_3863', slug: 'drum-sander-mountain-view-refinish-rathdrum', category: 'refinishing', alt: 'Drum sander refinishing hardwood floor with North Idaho mountain view, Rathdrum' },
  { src: 'IMG_6649', slug: 'lagler-edger-active-refinish-north-idaho', category: 'refinishing', alt: 'Lagler edger sander in active use during hardwood refinishing, North Idaho' },
  { src: 'IMG_6983', slug: 'drum-sander-revealing-fresh-wood-coeur-dalene', category: 'refinishing', alt: 'Drum sander revealing fresh wood beneath worn finish, Coeur d’Alene Idaho' },
  { src: 'IMG_5037', slug: 'sun-faded-hardwood-before-refinish-hayden', category: 'refinishing', alt: 'Sun-faded section of hardwood floor before refinishing, Hayden Idaho', },

  // ===== INSTALLATION (~16) =====
  { src: '133571A1-6289-40DA-8C81-1E45267CF8AD', slug: 'hickory-hardwood-install-kitchen-post-falls', category: 'installation', alt: 'Newly installed hickory hardwood floor in residential kitchen, Post Falls Idaho' },
  { src: '3EE69F24-15A0-4974-A66C-EF99041E0C53', slug: 'maple-hardwood-floor-install-rathdrum', category: 'installation', alt: 'Custom maple hardwood floor installation, Rathdrum Idaho' },
  { src: '4835C73B-FB30-4F17-AB09-C1B01CB150C5', slug: 'vertical-grain-fir-hardwood-floor-north-idaho', category: 'installation', alt: 'Locally milled vertical-grain fir hardwood floor install, North Idaho Inland Northwest' },
  { src: '563B8BC5-E19F-437D-AC6A-2690D3AC5776', slug: 'walnut-wide-plank-hardwood-install-coeur-dalene', category: 'installation', alt: 'Walnut wide-plank hardwood floor installation, Coeur d’Alene Idaho' },
  { src: '57537D7D-0CA8-422D-B06B-22C675CA1AE4', slug: 'white-oak-wide-plank-large-windows-hayden', category: 'installation', alt: 'White oak wide-plank hardwood floor with large windows, Hayden Idaho' },
  { src: '62955519-F533-4ABC-A014-921190858312', slug: 'circle-sawn-skip-sawn-hardwood-floor-post-falls', category: 'installation', alt: 'Circle-sawn skip-sawn custom hardwood floor with visible saw marks, Post Falls Idaho' },
  { src: '6A808AB0-E53B-4E36-8469-1F8F97488E2D', slug: 'walnut-multi-tone-hardwood-install-rathdrum', category: 'installation', alt: 'Multi-tone walnut hardwood floor installation, Rathdrum Idaho' },
  { src: '705F66D2-DA35-4933-A68E-0275A3AA236A', slug: 'hickory-hardwood-floor-log-cabin-north-idaho', category: 'installation', alt: 'Hickory hardwood floor installed in North Idaho log cabin home' },
  { src: 'DD9BF5F7-135E-4339-A780-1FA1496CC31D', slug: 'cerused-whitewashed-wide-plank-oak-coeur-dalene', category: 'installation', alt: 'Cerused whitewashed wide-plank oak hardwood floor, Coeur d’Alene Idaho' },
  { src: 'IMG_0066', slug: 'pneumatic-nailer-hardwood-floor-install-hayden', category: 'installation', alt: 'Craftsman installing hardwood floor with pneumatic nailer, Hayden Idaho' },
  { src: 'IMG_0068', slug: 'kneeling-craftsman-fitting-hardwood-boards-post-falls', category: 'installation', alt: 'Craftsman kneeling and fitting hardwood floor boards, Post Falls Idaho' },
  { src: 'IMG_0495', slug: 'custom-ash-inlay-border-hardwood-floor-rathdrum', category: 'installation', alt: 'Custom ash hardwood floor with inlay border detail, Rathdrum Idaho' },
  { src: 'IMG_1042', slug: 'mixed-direction-hickory-floor-layout-north-idaho', category: 'installation', alt: 'Custom mixed-direction hickory hardwood floor layout, North Idaho' },
  { src: 'IMG_1571', slug: 'drum-sander-vaulted-ceiling-mountain-view-coeur-dalene', category: 'installation', alt: 'Drum sander finishing hardwood floor in vaulted-ceiling great room with mountain view, Coeur d’Alene Idaho' },
  { src: 'IMG_2726', slug: 'wide-plank-hickory-great-room-log-home-hayden', category: 'installation', alt: 'Wide-plank hickory hardwood floor in log-home great room, Hayden Idaho' },
  { src: 'IMG_4847', slug: 'rift-sawn-oak-paneled-room-millwork-north-idaho', category: 'installation', alt: 'Rift-sawn quartersawn oak floor and paneling custom millwork, North Idaho' },
  { src: 'IMG_8599', slug: 'diamond-inlay-hickory-hardwood-feature-coeur-dalene', category: 'installation', alt: 'Custom diamond inlay pattern feature on hickory hardwood floor, Coeur d’Alene Idaho' },
  { src: 'IMG_8817', slug: 'wide-plank-hickory-vaulted-log-cabin-north-idaho', category: 'installation', alt: 'Wide-plank knotty hickory hardwood floor in vaulted log cabin, North Idaho' },

  // ===== STAIRCASES (~5) =====
  { src: 'IMG_4220', slug: 'dark-oak-stair-treads-white-risers-rathdrum', category: 'staircases', alt: 'Custom dark oak stair treads with white risers and natural handrail, Rathdrum Idaho' },
  { src: 'IMG_4746', slug: 'curved-laminated-oak-staircase-parts-shop-coeur-dalene', category: 'staircases', alt: 'Curved laminated oak staircase parts being built in shop, Coeur d’Alene Idaho' },
  { src: 'IMG_5205', slug: 'modern-oak-staircase-plaster-home-hayden', category: 'staircases', alt: 'Modern oak staircase installation in plaster-walled home, Hayden Idaho' },
  { src: 'IMG_5597', slug: 'modern-open-tread-oak-staircase-cable-rail-post-falls', category: 'staircases', alt: 'Modern open-tread oak staircase with cable rail, Post Falls Idaho' },
  { src: 'IMG_6199', slug: 'unfinished-light-oak-open-tread-stair-construction-north-idaho', category: 'staircases', alt: 'Unfinished light oak open-tread staircase mid-construction, North Idaho' },

  // ===== REPAIR (~2) =====
  { src: 'IMG_2967', slug: 'hardwood-board-replacement-in-progress-coeur-dalene', category: 'repair', alt: 'Hardwood floor board replacement repair in progress, Coeur d’Alene Idaho' },
  { src: 'IMG_2970', slug: 'hardwood-floor-repair-tools-fresh-red-oak-boards-hayden', category: 'repair', alt: 'Hardwood floor repair tools laid out with fresh red oak replacement boards, Hayden Idaho' },
];

// Strict caps — anything matching gets re-encoded in place to a real JPEG of reasonable size.
async function reencodeHeroIfBloated(file) {
  const full = path.join(PUBLIC_IMAGES, file);
  const stat = await fs.stat(full).catch(() => null);
  if (!stat || stat.size < HERO_REENCODE_THRESHOLD_BYTES) return null;

  const buf = await fs.readFile(full);
  const out = await sharp(buf)
    .rotate()
    .resize({ width: HERO_MAX_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: HERO_QUALITY, mozjpeg: true })
    .toBuffer();
  await fs.writeFile(full, out);
  return { file, before: stat.size, after: out.length };
}

async function processGalleryPhoto(item) {
  const src = path.join(SRC_DIR, `${item.src}.jpg`);
  const dst = path.join(GALLERY_OUT, `${item.slug}.jpg`);
  await sharp(src)
    .rotate()
    .resize({ width: GALLERY_MAX_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: GALLERY_QUALITY, mozjpeg: true })
    .toFile(dst);
  const stat = await fs.stat(dst);
  return { slug: item.slug, bytes: stat.size };
}

async function main() {
  await fs.mkdir(GALLERY_OUT, { recursive: true });

  // 1. Process gallery photos
  console.log(`Processing ${GALLERY.length} gallery photos...`);
  const galleryResults = [];
  for (const item of GALLERY) {
    try {
      const r = await processGalleryPhoto(item);
      galleryResults.push(r);
    } catch (e) {
      console.error(`FAILED ${item.src}: ${e.message}`);
    }
  }
  const totalGalleryBytes = galleryResults.reduce((a, b) => a + b.bytes, 0);
  console.log(`Gallery: ${galleryResults.length} files, total ${(totalGalleryBytes / 1024 / 1024).toFixed(1)}MB`);

  // 2. Re-encode bloated hero/background images in place
  const candidates = (await fs.readdir(PUBLIC_IMAGES)).filter((f) => f.endsWith('.jpg'));
  console.log(`\nChecking ${candidates.length} files in public/images for bloat...`);
  const heroResults = [];
  for (const f of candidates) {
    try {
      const r = await reencodeHeroIfBloated(f);
      if (r) heroResults.push(r);
    } catch (e) {
      console.error(`FAILED ${f}: ${e.message}`);
    }
  }
  const totalBefore = heroResults.reduce((a, b) => a + b.before, 0);
  const totalAfter = heroResults.reduce((a, b) => a + b.after, 0);
  console.log(`Hero/bg re-encoded: ${heroResults.length} files`);
  console.log(`  ${(totalBefore / 1024 / 1024).toFixed(1)}MB → ${(totalAfter / 1024 / 1024).toFixed(1)}MB`);
  heroResults.forEach((r) => {
    console.log(`  ${r.file}: ${(r.before / 1024 / 1024).toFixed(1)}MB → ${(r.after / 1024).toFixed(0)}KB`);
  });

  // 3. Emit gallery data for gallery.astro
  const dataPath = '/tmp/gallery-data.json';
  await fs.writeFile(
    dataPath,
    JSON.stringify(
      GALLERY.map((g) => ({ src: `/gallery/${g.slug}.jpg`, alt: g.alt, category: g.category })),
      null,
      2,
    ),
  );
  console.log(`\nGallery data written to ${dataPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
