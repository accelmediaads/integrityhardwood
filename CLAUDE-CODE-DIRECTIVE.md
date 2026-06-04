# Integrity Hardwood LLC — Full Website Build Directive

## Project Overview

Build a complete, production-ready, multi-page website for **Integrity Hardwood LLC**, a hardwood flooring company in North Idaho owned by **John Sandford**. The site should be built as a static site (Astro or 11ty recommended) deployable to Netlify, with full SEO infrastructure, local search optimization, AI discoverability, and a modern scroll-driven homepage experience.

The homepage scroll sequence prototype (HTML + GSAP ScrollTrigger) is included in this project as `/reference/index.html` — use its design system, typography, color palette, and scroll mechanics as the foundation.

---

## Business Context

### Company Info
- **Business Name:** Integrity Hardwood LLC
- **Owner:** John Sandford
- **Type:** Family-owned, small business. John personally does the work himself — this is a major selling point.
- **Location:** Based in Hayden / Dalton Gardens / Post Falls, Idaho area
- **Phone:** (208) 596-6758
- **Hours:** Monday–Friday 7:00 AM – 6:00 PM, Closed weekends
- **Contractor License:** RCE-34092 (Idaho) — NOTE: May need renewal, use placeholder until confirmed
- **Reviews:** 4.9 stars across 39 reviews (Birdeye), 5.0 on HomeAdvisor and Houzz
- **Facebook:** facebook.com/IntegrityHardwoodLLC (317 likes)
- **Old Website (down):** integrity-hardwood.com

### Brand Voice & Philosophy
From John's own website copy:
> "Integrity Hardwood is a North Idaho owned, small family business specializing in the installation and restoration of high quality, custom, site finished wood flooring. John Sandford is an expert at taking raw wood and creating a floor that is truly beautiful and unique!"

> "Solid wood flooring has been in existence for hundreds of years and remains one of the rare flooring options that will almost never be tossed into a landfill."

> "We only use high quality finish systems that will protect your investment for years to come! Above all else, we will treat you and your home with true Integrity!"

Key brand themes: craftsmanship, personal touch (John does the work himself), sustainability, family values, perfectionism, treating clients' homes with respect.

### Services Offered
From Houzz and HomeAdvisor profiles:
1. **Custom Hardwood Installation** — Site finished, prefinished, and engineered flooring including exotic and domestic hardwoods
2. **Hardwood Floor Refinishing / Restoration** — Sanding, filling, staining, finishing with high-quality finish systems
3. **Staircase Installation & Refinishing** — Carpet-to-wood conversions, matching existing wood on banisters, custom stair work around log staircases
4. **Floor Repair & Maintenance** — Spot repairs, board replacement, maintenance coats
5. **Laminate & Vinyl Installation** — Listed on HomeAdvisor profile
6. **Wood Floor Sales** — Listed on Houzz profile

### Service Area
Primary: Coeur d'Alene, Idaho and surrounding vicinity
Specific cities served: Coeur d'Alene, Hayden, Hayden Lake, Post Falls, Rathdrum, Dalton Gardens, Athol, Spirit Lake, Hauser, Huetter

### Customer Reviews (Real — for testimonial section)
Use these real review excerpts (attributed to first name + last initial, city):

**Review 1 — Paulette F.:**
"John Sandford did an outstanding job refinishing and integrating our new oak floors into our existing oak floors, totaling approximately 1600 square feet. The floor went from an older, dated looking wood floor to a beautiful, darker, contemporary and updated oak floor. He also transformed our stairs and platform from carpet into wood. John's quality of work was impeccable. He was neat, punctual, and pleasant to work with and is a perfectionist when it comes to his work."

**Review 2 — Staircase Customer:**
"John installed 2 new sets of stairs for us and they came out beautifully. The stairs had been carpeted so he had to match the existing wood on the banister. He worked on it until we were happy with the match. He also did a perfect job on the installation."

**Review 3 — Debbie K., Coeur d'Alene:**
"This is the person you will want to do your wood floors! John was very professional and he started and finished the job exactly as stated. We had our maple floors refinished and stained a different color. We are thrilled. They look beautiful."

**Review 4 — Danielle B.:**
"Professional, highly skilled, meticulous, outstanding craftsmanship and truly holds up to company name. We chose John out of 3 estimates; he installed hickory flooring throughout and we could not be happier."

**Review 5 — Phil (Oil Finish):**
"First class. Has the experience to handle any job. Did a difficult refinish of existing maple floor plus installation of new maple flooring in two other levels. Oil finish turned out great."

**Review 6 — Kelli:**
"We had a wonderful experience with John and were so happy to have found him! Our floors are exactly what we had hoped for! John worked hard and was enthusiastic about the job."

**Review 7 — Jayne:**
"John Sanford was absolutely fantastic. He is the ultimate professional flooring contractor. His skill in fitting the hardwood around the log staircase was excellent. He was quite meticulous in his selection of color and pattern of the hardwood and the finished product was simply gorgeous."

**Review 8 — Maren:**
"John at Integrity Hardwood is the real deal. From start to finish, every detail was communicated and he followed through on every item of the bid. He was prompt and on schedule every day, finishing the project slightly ahead of schedule even when we added more work for him at the last minute. He is an artist with wood floors."

### Competitive Landscape (North Idaho)
Main competitors in the CDA area:
- Beautiful Wood Floors (beautifulwoodfloors.net) — team-based, maintenance programs
- Black Forest Hardwood Floors (blackforestfloors.com) — NWFA certified, dust-free systems, BBB A+
- Blue Ribbon Hardwood Floors — Spokane-based, serves CDA, 25+ years
- Gentry Hardwood Floors
- Heritage Wood Crafters
- Spokane Hardwood Floors — covers CDA market from Spokane side

John's differentiators vs. competitors:
- He personally does the work (not a crew manager)
- Perfectionist reputation backed by consistent 5-star reviews
- Competitive pricing (multiple reviewers noted his bid was below competitors)
- Specializes in challenging work (maple staining, log staircase fitting, matching existing wood)
- Sustainability angle (wood floors never go to landfill)

---

## Site Architecture

### Pages to Build

```
/                           → Homepage (scroll sequence + hero)
/services/                  → Services overview hub
/services/hardwood-refinishing/    → Detailed refinishing page
/services/hardwood-installation/   → Detailed installation page
/services/staircase-refinishing/   → Detailed staircase page
/services/floor-repair/            → Repair & maintenance page
/about/                     → About John + company story
/gallery/                   → Before/after portfolio (placeholder grid)
/reviews/                   → Testimonials page
/contact/                   → Contact form + info + service area map
/blog/                      → Blog index (placeholder for future posts)
/blog/[slug]/               → Individual blog post template
/service-areas/coeur-dalene/       → CDA geo page
/service-areas/hayden/             → Hayden geo page
/service-areas/post-falls/         → Post Falls geo page
/service-areas/rathdrum/           → Rathdrum geo page
```

### Navigation Structure
- Logo + Business Name (left)
- Services (dropdown: Refinishing, Installation, Staircases, Repair)
- Gallery
- About
- Reviews
- Blog
- Contact
- CTA Button: "Free Estimate" → links to /contact/
- Phone number visible in header: (208) 596-6758

---

## Design System

### Typography
- **Display:** Playfair Display (serif) — headings, hero text
- **Body:** DM Sans — body copy, navigation, UI elements
- Both loaded from Google Fonts

### Color Palette
```css
:root {
  --color-cream: #F5F0E8;     /* Light backgrounds */
  --color-dark: #1A1612;       /* Primary dark / text on light */
  --color-warm: #8B7355;       /* Warm brown accent */
  --color-gold: #C4A265;       /* Primary accent — CTAs, highlights */
  --color-deep: #2C241C;       /* Deep brown — footer, dark sections */
}
```

### Design Tone
Luxury/refined editorial — think Architectural Digest meets craftsman workshop. Dark backgrounds with warm gold accents. Rich photography. Generous whitespace. Avoid anything that looks like a generic contractor template.

### Animations
- GSAP ScrollTrigger for homepage scroll sequence (already built)
- Subtle fade-up reveals on scroll for other pages (use Intersection Observer or GSAP)
- Smooth page transitions if using Astro View Transitions
- Ken Burns subtle zoom on hero images

---

## SEO & Technical Requirements

### On-Page SEO
- Unique `<title>` and `<meta name="description">` for every page
- Proper heading hierarchy (single H1 per page, H2s for sections, H3s for subsections)
- Alt text on all images
- Internal linking between service pages, blog posts, and geo pages
- Breadcrumb navigation with schema markup

### Local SEO
- **LocalBusiness schema markup** (JSON-LD) on every page:
  ```json
  {
    "@context": "https://schema.org",
    "@type": "HomeAndConstructionBusiness",
    "name": "Integrity Hardwood LLC",
    "owner": "John Sandford",
    "telephone": "(208) 596-6758",
    "address": {
      "@type": "PostalAddress",
      "addressLocality": "Hayden",
      "addressRegion": "ID",
      "postalCode": "83835"
    },
    "areaServed": ["Coeur d'Alene", "Hayden", "Post Falls", "Rathdrum", "Dalton Gardens", "Athol", "Spirit Lake", "Hayden Lake"],
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.9",
      "reviewCount": "39"
    }
  }
  ```
- **Service schema** on each service page
- **Review schema** on testimonials page
- **NAP consistency** — Name, Address, Phone on every page footer
- **Service area pages** targeting "[service] + [city]" keywords

### Technical SEO
- `sitemap.xml` auto-generated
- `robots.txt` allowing all crawlers
- Canonical URLs on every page
- Open Graph + Twitter Card meta tags for social sharing
- Proper 301 redirects configured
- Mobile responsive (test at 375px, 768px, 1024px, 1440px)
- Core Web Vitals optimized (lazy load images below fold, preload hero image, minimize CLS)
- Semantic HTML5 elements (`<header>`, `<nav>`, `<main>`, `<article>`, `<section>`, `<footer>`)

### AI Discoverability
- Create `/llms.txt` file describing the business for AI crawlers
- Clean, parseable HTML structure that LLMs can extract information from
- FAQ sections on service pages using `<details>` or FAQ schema markup
- Structured data throughout

### Performance
- Optimize all images (WebP with JPEG fallback, responsive srcset)
- Lazy load below-fold images
- Preload critical fonts and hero image
- Minify CSS/JS in production build
- Target Lighthouse score: 90+ across all categories

---

## Page-by-Page Content Guide

### Homepage (`/`)
Use the scroll sequence prototype as the foundation. Structure:
1. **Hero** — John's portrait photo, left-aligned headline "Every Floor Has a Story", tagline, scroll CTA
2. **Scroll Sequence** — 6-frame transformation (beat-up floor → sanding → filling → smooth wood → staining → reveal) with GSAP ScrollTrigger, Ken Burns motion, crossfade dissolves
3. **Brief Services Overview** — 3-4 card grid linking to service pages
4. **Social Proof Strip** — "4.9 Stars · 39 Reviews · 75%+ Referral Rate · North Idaho Family Owned"
5. **Featured Testimonial** — Pull best review quote
6. **CTA Section** — "Your Floors Deserve a Second Life" + Free Estimate button
7. **Footer** — NAP info, navigation, service areas, license #

### Services Hub (`/services/`)
Overview page with hero image, brief intro to Integrity's approach, and cards for each service with thumbnail + description + "Learn More" link.

### Hardwood Refinishing (`/services/hardwood-refinishing/`)
**Target Keywords:** hardwood floor refinishing Coeur d'Alene, wood floor refinishing North Idaho, hardwood restoration Hayden ID

Content sections:
- Hero with before/after imagery
- "Our Refinishing Process" — Step-by-step (mirrors the scroll sequence: assessment, sanding, filling, final sand, staining, sealing)
- Wood species we refinish (oak, maple, hickory, walnut, exotic hardwoods)
- Finish options (oil-based, water-based, natural, custom stain colors)
- FAQ section (How long does refinishing take? Can you match my existing stain? Do I need to move out? What's the dust situation?)
- CTA: Free In-Home Estimate
- [PLACEHOLDER: Video embed of John working]
- [PLACEHOLDER: Before/after gallery specific to refinishing]

### Hardwood Installation (`/services/hardwood-installation/`)
**Target Keywords:** hardwood floor installation Coeur d'Alene, custom wood floor installation North Idaho

Content sections:
- Types of installation: site-finished solid hardwood, prefinished, engineered
- Wood species available: domestic (oak, maple, hickory, walnut, cherry) and exotic hardwoods
- Installation process overview
- Why site-finished vs. prefinished
- FAQ section
- [PLACEHOLDER: Gallery of installations]

### Staircase Work (`/services/staircase-refinishing/`)
**Target Keywords:** staircase refinishing North Idaho, carpet to hardwood stairs Coeur d'Alene

Content sections:
- Carpet-to-wood conversions
- Stair refinishing and stain matching
- Custom stair work (including log staircases — mentioned in reviews)
- Banister and railing matching
- [PLACEHOLDER: Staircase portfolio images]

### Floor Repair (`/services/floor-repair/`)
**Target Keywords:** hardwood floor repair Coeur d'Alene, wood floor maintenance North Idaho

Content sections:
- Board replacement
- Scratch and gouge repair
- Water damage restoration
- Maintenance coating and recoating
- When to repair vs. refinish

### About Page (`/about/`)
Content sections:
- John's story — [PLACEHOLDER: John to provide personal background, how he got into hardwood flooring]
- Family business values
- "John personally does his own work" — the big differentiator
- Sustainability angle — wood floors lasting centuries, never going to landfill
- Commitment to quality finish systems
- [PLACEHOLDER: Photo of John, family photo if available, action shots]

### Gallery (`/gallery/`)
- Responsive masonry or grid layout
- Filter by category: Refinishing, Installation, Staircases, Repair
- [PLACEHOLDER: Grid of 12-20 thumbnail placeholders — John to supply actual project photos]
- Each image should have alt text with service type + wood species + location

### Reviews (`/reviews/`)
- Featured testimonials from the reviews listed above
- Link to Google Reviews, HomeAdvisor, Houzz profiles
- Aggregate rating display
- [PLACEHOLDER: Google Reviews embed or widget]

### Contact (`/contact/`)
- Contact form (Name, Email, Phone, Service Type dropdown, Message, Preferred Contact Method)
- Form should submit to [PLACEHOLDER: endpoint — Netlify Forms, Formspree, or Monday.com webhook]
- Phone number: (208) 596-6758
- Hours: Mon-Fri 7am-6pm
- Service area map showing coverage area
- "Free In-Home Estimate" messaging
- [PLACEHOLDER: Google Maps embed centered on service area]

### Blog (`/blog/`)
- Blog index with card grid layout
- Individual post template with author, date, reading time, related posts
- [PLACEHOLDER: 3 starter blog post titles as drafts]:
  1. "How Long Does Hardwood Floor Refinishing Take? A North Idaho Guide"
  2. "Oil vs. Water-Based Finish: Which Is Right for Your Floors?"
  3. "5 Signs Your Hardwood Floors Need Refinishing"

### Service Area Pages (`/service-areas/[city]/`)
Each page should have:
- City-specific H1: "Hardwood Floor Refinishing in [City], Idaho"
- Brief description of services available in that area
- Mention of proximity / service radius
- Link to all service pages
- CTA to contact
- [PLACEHOLDER: Local landmark or neighborhood references for each city]

---

## Files Included in This Project

```
/reference/index.html          → Homepage scroll prototype (use as design reference)
/reference/images/hero.jpg     → John Sandford portrait photo (hero)
/reference/images/frame1.jpg   → Beat-up floor
/reference/images/frame2.jpg   → Sanding
/reference/images/frame3.jpg   → Filling with trowel
/reference/images/frame4.jpg   → Macro smooth wood grain
/reference/images/frame5.jpg   → Buffer machine staining
/reference/images/frame6.jpg   → Final reveal — staged room
```

---

## Placeholder Markers

Use `[PLACEHOLDER: description]` for any content that requires John's input. Key placeholders:
- John's personal bio / origin story
- Real project photos (before/after)
- Video content for service pages
- Google Maps embed code
- Form submission endpoint
- Blog post full content
- Contractor license confirmation
- Google Business Profile link
- Exact street address (for schema — currently using general Hayden, ID)

---

## Deployment

- **Host:** Netlify
- **Domain:** [PLACEHOLDER: to be determined]
- **SSL:** Auto via Netlify (Let's Encrypt)
- **Build:** Static site generator output
- **Forms:** Netlify Forms or external endpoint
- **Analytics:** [PLACEHOLDER: Google Analytics 4 tag]

---

## Priority Order

1. Homepage with scroll sequence (port from prototype)
2. Contact page with form
3. Services hub + individual service pages
4. About page
5. Reviews page
6. Gallery (placeholder grid)
7. Service area pages
8. Blog system with template
9. SEO infrastructure (sitemap, robots, schema, OG tags)
10. Performance optimization pass
