# SongReview design system

Recorded from the code; change the code first, then this file.

## Colors, light

Source: `src/app.css` (`:root`)

| Token | Value | Usage |
| --- | --- | --- |
| `--primary` | `#6a0dad` | Button fill, white text on top |
| `--primary-hover` | `#5b0b9c` | Hover of filled buttons |
| `--primary-text` | `#6a0dad` | Links, active tab, outlined buttons |
| `--primary-light` | `#7c3aed` | Small accents, focus ring |
| `--bg` | `#f8f8f8` | Page |
| `--bg-card` | `#ffffff` | Cards, header |
| `--bg-elevated` | `#ffffff` | Menus |
| `--text-primary` | `#111827` | Headings, body |
| `--text-secondary` | `#4b5563` | Supporting text |
| `--text-tertiary` | `#666d7a` | Dates, counts, placeholders |
| `--border` | `#e5e7eb` | Dividers, card edges |
| `--border-strong` | `#868d9b` | Edge of input fields |
| `--accent-bg` | `#f3e8ff` | Tags, highlighted row |
| `--star` | `#b45309` | Ratings |
| `--success` | `#047857` | Completed state |
| `--danger` | `#b91c1c` | Errors |

## Colors, dark

Source: `src/app.css` (`html.dark`). `--primary` and `--primary-hover` are inherited from light.

| Token | Value | Usage |
| --- | --- | --- |
| `--primary` | `#6a0dad` | Button fill, white text on top |
| `--primary-hover` | `#5b0b9c` | Hover of filled buttons |
| `--primary-text` | `#c4b5fd` | Links, active tab, outlined buttons |
| `--primary-light` | `#a78bfa` | Small accents, focus ring |
| `--bg` | `#0a0a0f` | Page |
| `--bg-card` | `#12121a` | Cards, header |
| `--bg-elevated` | `#1a1a26` | Menus |
| `--text-primary` | `#f3f4f6` | Headings, body |
| `--text-secondary` | `#9ca3af` | Supporting text |
| `--text-tertiary` | `#8b93a1` | Dates, counts, placeholders |
| `--border` | `#2a2a3a` | Dividers, card edges |
| `--border-strong` | `#6c7080` | Edge of input fields |
| `--accent-bg` | `rgba(167, 139, 250, 0.12)` | Tags, highlighted row |
| `--star` | `#f59e0b` | Ratings |
| `--success` | `#34d399` | Completed state |
| `--danger` | `#f87171` | Errors |

## Typography

Family: `'Inter', sans-serif` (`src/app.css`). Weights 400, 500, 600, 700.

| Role | Size | Source |
| --- | --- | --- |
| Home title | 2rem, 700 | `src/routes/+page.svelte` |
| Section title | 1.3rem, 600 | `src/routes/+page.svelte` |
| Card title | 0.95rem to 1rem, 600 | `src/lib/components/AlbumCard.svelte`, `SongCard.svelte` |
| Supporting text | 0.83rem to 0.9rem | components |

## Spacing

Card padding 12px to 16px, detail cards 28px, list gap 8px, grid gap 20px, page padding 20px (16px up to 640px). Content width 1240px, reading pages 800px. Sources: `src/routes/+layout.svelte`, `src/routes/**`.

## Radius

Covers 8px to 14px, cards 12px to 16px, pills and buttons 20px to 24px. Sources: `src/lib/components/*.svelte`.

## Shadows

Card hover `0 4px 16px rgba(106, 13, 173, 0.1)`. Source: `src/lib/components/AlbumCard.svelte`.

## Motion

Color changes 0.3s ease, hover 0.2s, cards rise 1px to 2px on hover. All off with `prefers-reduced-motion`. Source: `src/app.css`, `src/lib/components/*.svelte`.

## Component rules

- White text goes only on `--primary` and `--primary-hover`; violet text uses `--primary-text` or `--primary-light`.
- Text on `--bg` and `--bg-card` keeps at least 4.5:1.
- Every control shows the global `:focus-visible` ring (`src/app.css`).
