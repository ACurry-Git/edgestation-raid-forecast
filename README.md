# Raid Forecast

An [EdgeStation](https://chainlist.github.io/edgestation/docs) widget that shows ARC Raiders map
conditions for **Europe and North America side by side**.

- Every map with its condition **now** and **next hour**, for both regions. Since patch 1.42 the
  schedule is offset by region, so the two columns differ.
- A large **countdown** to the top of the hour, when every map changes, with a progress bar and
  the local time of the next cycle.
- Conditions you list in the settings are **highlighted** in the accent color.
- Keeps the last schedule it fetched, so it shows at once after a restart and while offline.
- Built for **4x2** and **3x2**. Colors follow your EdgeStation theme, or pick Mint.

Data comes from the free [MetaForge](https://metaforge.app/arc-raiders) events schedule (no key).
The widget fetches each region about every 30 minutes, well under MetaForge's free limit, and links
back to MetaForge as its terms ask. MetaForge is a community site; Embark Studios does not provide
the data. Not affiliated with Embark Studios.

## Install

In PowerShell:

```powershell
irm https://github.com/ACurry-Git/edgestation-raid-forecast/releases/latest/download/install.ps1 | iex
```

Then in EdgeStation open Settings → Widgets → Installed → Rescan, and add Raid Forecast to a page
at 4x2 or 3x2.

## Settings

| Setting | Choices | Default |
| --- | --- | --- |
| Conditions to highlight | Comma list of condition names | `Night Raid, Matriarch` |
| Colors | Match EdgeStation, Mint | Match EdgeStation |
| Time format | Automatic, 12-hour, 24-hour | Automatic |

## Build

```
npm ci
npm run build
```

`dist/main.js`, `manifest.json`, `icon.svg` and `LICENSE` make up the widget. Pushing to `main`
with a raised `version` in `manifest.json` publishes a release with `widget.zip` and `install.ps1`.
