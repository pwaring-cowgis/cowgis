Wichita Transit Explore v0.1 - initial integration test
Upload this entire folder to cowgis on GitHub Pages or an HTTPS IIS site.
Open /cowgis/wichita-transit-explore/ and allow location, or search an address / tap map.
No Google API key. Google Maps opens externally for trip calculations; scheduled URL is undocumented.
Nearby stops: eight closest within one mile, straight-line distance. Routes intersecting that radius are shown; not necessarily all serve each stop. Select a stop for InfoPoint departures. Refresh re-queries selected area; GPS button updates location (not continuous tracking).
GIS and InfoPoint must permit browser requests. Live services and locator URL were not verified in this build environment. If departures fail, use the provided InfoPoint link. No fabricated data. No tickets or vehicle tracking.
PWA requires HTTPS; install from Safari or Chrome. Offline transit data is not supported. Accessibility and device testing remain necessary.
