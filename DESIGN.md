# Gladiator Lift — Design Direction

## Identity & Purpose
- **Product:** Gladiator Lift (`gladiator-lift`), a mobile-first gamified strength and climbing gym tracker for Chop Shop Gym sessions.
- **Audience:** Kyle (climber rehabbing Left Digit III complete FDS avulsion with intact 5/5 FDP, building full-body gym strength) and his wife (training side-by-side).
- **Visual Language:** Dark Gunmetal Grey & Crimson Red forge telemetry. Matte steel panels, angular chamfered corners, WoW PvP Arena rank crests, zero generic neon gradients.
- **Dial:** ENERGY 2 / RHYTHM 2 / MOTION 2

## Color System (Grey & Red Theme)
- **Canvas Ground:** `#0E0F12` (Deep Forged Charcoal)
- **Surface Primary:** `#16181D` (Gunmetal Panel)
- **Surface Elevated:** `#1F2229` (Brushed Steel Card)
- **Border Structural:** `#2E323C` (Machined Edge)
- **Text Primary:** `#F2F4F7` (Bone White — >15:1 contrast on `#0E0F12`)
- **Text Secondary:** `#A4ACB8` (Forged Silver — >7.5:1 contrast on `#16181D`)
- **Primary Accent:** `#D92638` (Arena Crimson — key CTAs, active rank highlight, muscle contraction glow)
- **Accent Hover / Bright:** `#F03E4F` (Ember Red — large text & active indicators, >4.6:1 contrast on `#16181D`)
- **Rank Tier Metallics:** Iron `#78808C`, Bronze `#B87D4B`, Silver `#C4CBD4`, Crimson `#D92638`, Royal Crimson-Gold `#E0A43B` (strictly confined to WoW PvP Rank Crests).

## Typography
- **Display / Headings:** `Barlow Condensed` (700/800) — athletic scoreboard/arena weight, tight vertical rhythm, matches heavy steel & PvP rank title feel.
- **Body / Telemetry:** `IBM Plex Sans` (400/500/600) — clean tabular-numeral readability in gym lighting.
- **Numbers / CR / Weights:** `font-variant-numeric: tabular-nums` so set logs, timers, and Arena Rating counters never jitter.

## Layout & Mobile Architecture
- **Phone-First Flow:** Bottom navigation bar (4 destinations: `Workout`, `Arena`, `Library`, `History`) with 56px height + `env(safe-area-inset-bottom)` and bottom padding on main content so nothing is hidden.
- **Tablet & Desktop Reflow:** 3 breakpoints (`<680px` single-column mobile + bottom nav, `680px–1040px` 2-column balanced layout, `>1040px` compact top bar + asymmetric 2-column workspace).
- **Tap Targets:** Minimum 44×44px for every stepper, checkbox, tab, and button.
