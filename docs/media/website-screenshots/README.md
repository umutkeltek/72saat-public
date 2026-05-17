# Companion website screenshots

The README and `docs/WEBSITE.md` reference five screenshots from the
companion site at <https://72saat.pages.dev>. They are not in the repo
yet — capture them at 1440×900 (desktop, light/default theme) and drop
them in this directory with the exact filenames below.

| Expected filename | What to capture |
|---|---|
| `01-hero.png` | Hero / one-sentence-thesis above the fold |
| `02-district-priors.png` | Istanbul 39-district interactive map |
| `03-model-card-t021.png` | T021 BEFORE/AFTER side-by-side in the model card section |
| `04-first-72h-timeline.png` | First-72-hours hour-by-hour timeline |
| `05-citation-registry.png` | The 80-source citation registry at the bottom of the site |

## Capture recipe

1. Open <https://72saat.pages.dev> in a Chromium-based browser.
2. Set viewport to 1440 × 900 (DevTools → Device Toolbar → Responsive).
3. Scroll to each section, use the browser's screenshot tool to capture
   the visible viewport, save as the exact filename above.
4. (Optional) Compress with an image-optimizer (e.g. `pngcrush -rem alla
   -ow ./*.png`) to keep file sizes ≤ 500 KB each.

Once committed, the screenshots will render inline on the GitHub README
and `docs/WEBSITE.md`.
