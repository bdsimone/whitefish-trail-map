# Whitefish 3D trail map

An unofficial, interactive 3D ski trail map of Whitefish Mountain, Montana, with a personal trail checklist.
It is a plain web page: no accounts, no tracking, and it works offline once opened.

- `site/` is the whole website. `data.js` holds the trails, lifts and terrain, and `status.json` holds the open and groomed trails.
- `site/route.js` works out directions: the fastest or easiest way between two points on trails and lifts. It builds its network from `data.js`, so a new trail is picked up by itself.
- `scripts/update_status.py` reads the resort's snow report once a day. `.github/workflows/site.yml` runs it and publishes the site.
- When the resort lists a trail the map doesn't know, the workflow opens an issue. Draw the trail in `site/data.js`, then add its name to `scripts/known_trails.json`.

Try it locally with `python3 -m http.server -d site`.

## Sources

- Trails and lifts © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. The trail and lift data in `site/data.js` is available under the same license.
- Elevation: U.S. Geological Survey 3D Elevation Program.
- Difficulty, open and groomed trails: [resort snow report](https://skiwhitefish.com/snowreport/).
- `site/vendor/` holds three.js (MIT) and the Overpass font (OFL), with their licenses.

Not affiliated with Whitefish Mountain Resort. Don't use it to navigate; follow resort signs and closures.
