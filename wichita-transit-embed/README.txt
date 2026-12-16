Wichita Transit Embed prototype
1. Enable Maps Embed API in Google Cloud and configure billing.
2. Create a website-restricted API key restricted to Maps Embed API only.
3. Allow https://pwaring-cowgis.github.io/* and https://gismaps.wichita.gov/* (and your HTTPS IIS test origin if different).
4. Replace YOUR_MAPS_EMBED_API_KEY in config.js. Browser keys are visible; never use an unrestricted key.
5. Upload the entire wichita-transit-embed folder to GitHub Pages or IIS. IIS may require .webmanifest MIME type application/manifest+json.
6. Open https://pwaring-cowgis.github.io/cowgis/wichita-transit-embed/ after deployment.
The embedded map uses default departure time, not the selected date/time. The external scheduled link uses the previously tested undocumented URL format. GPS requires HTTPS or localhost and permission. Google map styling is controlled by Google; the surrounding UI follows system theme. Live map and device testing require a configured key. No Routes API calls. Existing app remains separate.
