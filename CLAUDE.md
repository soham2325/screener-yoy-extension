# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

A Manifest V3 Chrome extension for [screener.in](https://screener.in) that adds:
- **YoY badges** inline on financial table cells (color-coded by magnitude and metric type)
- **Hover chart popup** — dual-axis canvas chart (absolute values + YoY % bars) on key metric rows
- **Side panel** — collapsible trends panel with sparklines, CAGR, and trend direction
- **AI analysis** — sends extracted financial data to OpenAI's `gpt-4o-mini` and renders the structured response

## Loading the Extension

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select this directory

After editing any file, click the **↺ refresh** icon on the extension card at `chrome://extensions`.

## Architecture

There are only three files:

- **`manifest.json`** — MV3 config; content script runs at `document_idle` on all `screener.in` URLs; uses `storage` permission for the OpenAI key and `host_permissions` for `api.openai.com`
- **`content.js`** — all logic in a single flat script (no modules, no bundler)
- **`styles.css`** — all styles injected alongside the content script

### Data flow in `content.js`

1. `processTables()` — scans `table.data-table, table.ranges-table` with `≥2` time-labelled columns, filters rows by `KEY_METRICS`, calls `processRow()` to inject YoY badges, and populates the global `tableData[]` array used by the panel and AI feature.
2. `processRow()` — compares adjacent cells left→right (oldest→newest), calls `computeYoY()` which is **inverse-aware**: metrics in `INVERSE_KEYS` (debt, costs, liabilities) treat increases as bad/red.
3. `attachHover()` — adds `mouseenter`/`mouseleave` listeners to key-metric rows; `showPopup()` positions and draws a `<canvas>` chart via `drawChart()`.
4. The side panel (created once in `createPanel()`) calls `updatePanel()` after each `processTables()` run. The AI section calls `runAnalysis()` which retrieves the stored key from `chrome.storage.sync`, builds a prompt via `buildPrompt()`, POSTs to OpenAI, and renders via `mdToHtml()`.
5. A `MutationObserver` on `document.body` debounces (300 ms) re-runs of `processTables()` + `attachHover()` to handle screener.in's dynamic content loads.

### Key constants

| Constant | Purpose |
|---|---|
| `KEY_METRICS` | Row label substrings that trigger YoY processing |
| `INVERSE_KEYS` | Metrics where growth = bad (costs, debt, liabilities) |
| `TIME_RE` | Regex to detect time-labelled columns (year/quarter headers) |
| `YOY_CLASS` | CSS class on injected badges; used to guard against double-processing |

### YoY color thresholds (non-inverse metrics)

| Range | Class | Color |
|---|---|---|
| > +15% | `yoy-hi-pos` | Strong green |
| 0–15% | `yoy-pos` | Amber |
| < 0% | `yoy-neg` | Red |
| < -15% | `yoy-hi-neg` | Deep red |
| Sign flip (loss→profit) | `yoy-turn` | Blue italic |

Inverse metrics flip the green/red assignment.
