"use strict";

const GEOCODER = "https://gismaps.wichita.gov/ageweb/rest/services/Geocode/AGSComposite/GeocodeServer";

// This composite locator does not support /suggest. Query real address points
// for autocomplete rather than treating fuzzy geocoding as prefix matching.
const ADDRESS_POINTS = "https://gismaps.wichita.gov/ageweb/rest/services/COWGIS/AccelaAPO/MapServer/0";

// Senators represent the entire state. Senate.gov currently lists these two
// Kansas senators; keeping them local avoids a slow, rate-limited API request.
const KANSAS_SENATORS = ["Jerry Moran", "Roger Marshall"];

const LAYERS = {
  council: "https://gismaps.wichita.gov/ageweb/rest/services/COWGIS/Districts/MapServer/3",
  bocc: "https://gismaps.wichita.gov/ageweb/rest/services/COWGIS/Districts/MapServer/1",
  house: "https://gismaps.wichita.gov/ageweb/rest/services/MISC/Government/MapServer/10",
  senate: "https://gismaps.wichita.gov/ageweb/rest/services/MISC/Government/MapServer/11",
  usd: "https://gismaps.wichita.gov/ageweb/rest/services/MISC/Government/MapServer/19",
  boe: "https://gismaps.wichita.gov/ageweb/rest/services/MISC/Government/MapServer/18",
  usHouse: "https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NTAD_Congressional_Districts/FeatureServer/0"
};

const form = document.getElementById("addressForm");
const addressInput = document.getElementById("address");
const suggestionsEl = document.getElementById("suggestions");
const statusEl = document.getElementById("status");
const searchButton = document.getElementById("searchButton");
const resultsCard = document.getElementById("resultsCard");
const newSearchButton = document.getElementById("newSearch");
const cityLogo = document.querySelector(".city-logo");
function showCityBrand() {
  cityLogo.hidden = true;
  document.getElementById("cityBrand").hidden = false;
}
cityLogo.addEventListener("error", showCityBrand);
if (cityLogo.complete && !cityLogo.naturalWidth) showCityBrand();

let suggestTimer = null;
let suggestAbort = null;
let selectedMagicKey = null;
let activeSuggestion = -1;
let currentSuggestions = [];
let suggestionVersion = 0;
const REQUEST_TIMEOUT_MS = 15000;
const US_HOUSE_TIMEOUT_MS = 30000;

async function requestJSON(url, signal, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    const data = await response.json();
    if (data.error) throw new Error(data.error.message || "ArcGIS service error");
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

function cancelSuggestions() {
  clearTimeout(suggestTimer);
  suggestAbort?.abort();
  suggestionVersion++;
}

function setStatus(message = "", kind = "") {
  statusEl.textContent = message;
  statusEl.className = `status${kind ? ` ${kind}` : ""}`;
}

function setLoading(isLoading) {
  searchButton.disabled = isLoading;
  addressInput.readOnly = isLoading;
  form.setAttribute("aria-busy", String(isLoading));
  searchButton.classList.toggle("loading", isLoading);
  searchButton.querySelector(".button-label").textContent = isLoading ? "Searching" : "Search";
}

function hideSuggestions() {
  cancelSuggestions();
  addressInput.removeAttribute("aria-activedescendant");
  suggestionsEl.hidden = true;
  suggestionsEl.innerHTML = "";
  addressInput.setAttribute("aria-expanded", "false");
  activeSuggestion = -1;
  currentSuggestions = [];
}

function renderSuggestions(items) {
  suggestionsEl.innerHTML = "";
  currentSuggestions = items;
  activeSuggestion = -1;

  if (!items.length) {
    hideSuggestions();
    return;
  }

  items.forEach((item, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion-item";
    button.id = `suggestion-${index}`;
    button.tabIndex = -1;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.textContent = item.text;
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    button.addEventListener("click", () => chooseSuggestion(index));
    suggestionsEl.appendChild(button);
  });

  suggestionsEl.hidden = false;
  addressInput.setAttribute("aria-expanded", "true");
}

function chooseSuggestion(index) {
  const item = currentSuggestions[index];
  if (!item) return;

  // Keep the locator's full suggested address now that the City field is gone.
  addressInput.value = item.text;
  selectedMagicKey = item.magicKey || null;
  hideSuggestions();
  addressInput.focus();
}

function updateActiveSuggestion() {
  [...suggestionsEl.children].forEach((el, index) => {
    el.classList.toggle("active", index === activeSuggestion);
    el.setAttribute("aria-selected", String(index === activeSuggestion));
    if (index === activeSuggestion) {
      addressInput.setAttribute("aria-activedescendant", el.id);
      el.scrollIntoView({ block: "nearest" });
    }
  });
}

addressInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hideSuggestions();
    return;
  }
  if (suggestionsEl.hidden || !currentSuggestions.length) return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    activeSuggestion = (activeSuggestion + 1) % currentSuggestions.length;
    updateActiveSuggestion();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeSuggestion = activeSuggestion <= 0 ? currentSuggestions.length - 1 : activeSuggestion - 1;
    updateActiveSuggestion();
  } else if (event.key === "Enter" && activeSuggestion >= 0) {
    event.preventDefault();
    chooseSuggestion(activeSuggestion);
  } else if (event.key === "Escape" || event.key === "Tab") {
    hideSuggestions();
  }
});

addressInput.addEventListener("input", () => {
  selectedMagicKey = null;
  hideSuggestions();

  const address = addressInput.value.trim();

  if (address.length < 3) {
    hideSuggestions();
    return;
  }

  suggestTimer = setTimeout(() => getSuggestions(address), 220);
});


document.addEventListener("click", (event) => {
  if (!event.target.closest(".autocomplete-wrap")) hideSuggestions();
});

function normalizeStreet(text) {
  const tokens = text.trim().toUpperCase().replace(/\./g, "").split(/\s+/);
  const directions = { NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W",
    NORTHEAST: "NE", NORTHWEST: "NW", SOUTHEAST: "SE", SOUTHWEST: "SW" };
  const suffixes = { STREET: "ST", AVENUE: "AVE", BOULEVARD: "BLVD", DRIVE: "DR",
    ROAD: "RD", COURT: "CT", LANE: "LN", PLACE: "PL", TERRACE: "TER", PARKWAY: "PKWY" };
  if (directions[tokens[1]]) tokens[1] = directions[tokens[1]];
  const last = tokens.length - 1;
  if (suffixes[tokens[last]]) tokens[last] = suffixes[tokens[last]];
  return tokens.join(" ");
}

function parseAddressPrefix(text) {
  const parts = text.split(",");
  const street = normalizeStreet(parts[0]);
  const city = (parts[1] || "").trim().toUpperCase().replace(/\s+/g, " ");
  // Never let user-entered SQL wildcards broaden an address search.
  if (!/^\d+[A-Z]?(?:\s+[\p{L}\p{N}\s'\/#-]+)?$/u.test(street) ||
      (city && !/^[\p{L}\s'-]+$/u.test(city))) return null;
  return { street, city };
}

function matchesAddressPrefix(text, prefix) {
  const parts = text.split(",");
  const street = normalizeStreet(parts[0]);
  const requestedNumber = prefix.street.split(" ")[0];
  if (street.split(" ")[0] !== requestedNumber) return false;
  return street.startsWith(prefix.street) && (!prefix.city ||
    (parts[1] || "").trim().toUpperCase().startsWith(prefix.city));
}

async function getSuggestions(address) {
  cancelSuggestions();
  const controller = new AbortController();
  suggestAbort = controller;
  const version = suggestionVersion;
  const isCurrent = () => version === suggestionVersion && !controller.signal.aborted && addressInput.value.trim() === address;
  const prefix = parseAddressPrefix(address);
  if (!prefix) return;
  try {
    let items;
    try {
      items = await getAddressPointSuggestions(prefix, controller.signal);
    } catch (error) {
      if (!isCurrent()) return;
      console.warn("Address point autocomplete unavailable; trying matching candidates:", error);
      items = await getCandidateSuggestions(address, prefix, controller.signal);
    }
    if (isCurrent()) renderSuggestions(items);
  } catch (error) {
    if (!isCurrent()) return;
    console.warn("Address autocomplete unavailable:", error);
    hideSuggestions();
    setStatus("Address suggestions are unavailable. Enter a full address and select Search.");
  }
}

async function getAddressPointSuggestions(prefix, signal) {
  const escapeSQL = text => text.replace(/'/g, "''");
  const houseNumber = /^\d+/.exec(prefix.street)[0];
  let where = `HNO = ${Number(houseNumber)} AND UPPER(LABEL) LIKE '${escapeSQL(prefix.street)}%'`;
  if (prefix.city) {
    const city = escapeSQL(prefix.city);
    where += ` AND (UPPER(POSTCO) LIKE '${city}%' OR UPPER(MUNI) LIKE '${city}%')`;
  }
  const params = new URLSearchParams({
    f: "json", where, outFields: "LABEL,POSTCO,MUNI,ZIP",
    returnGeometry: "false", orderByFields: "LABEL,POSTCO",
    resultRecordCount: "40", returnDistinctValues: "true"
  });
  const data = await requestJSON(`${ADDRESS_POINTS}/query?${params}`, signal);
  if (!Array.isArray(data.features)) throw new Error("Invalid address point response");
  const seen = new Set();
  const items = [];
  for (const feature of data.features) {
    const attrs = feature.attributes || {};
    const label = String(attrs.LABEL || "").trim();
    const city = String(attrs.POSTCO || attrs.MUNI || "").trim();
    if (!label) continue;
    const zip = String(attrs.ZIP || "").trim();
    const text = `${label}${city ? `, ${city}` : ""}, KS${zip ? ` ${zip}` : ""}`;
    if (!matchesAddressPrefix(text, prefix) || seen.has(text.toUpperCase())) continue;
    seen.add(text.toUpperCase());
    items.push({ text, magicKey: null });
    if (items.length === 8) break;
  }
  return items;
}

async function getCandidateSuggestions(searchText, prefix, signal) {
  const params = new URLSearchParams({
    f: "json", SingleLine: searchText, outFields: "Match_addr",
    outSR: "4326", maxLocations: "8"
  });
  const data = await requestJSON(`${GEOCODER}/findAddressCandidates?${params}`, signal);
  if (!Array.isArray(data.candidates)) throw new Error("Invalid candidate response");
  const seen = new Set();
  const items = [];
  for (const candidate of data.candidates) {
    const text = candidate.address || candidate.attributes?.Match_addr;
    if (!text || !matchesAddressPrefix(text, prefix) || seen.has(text.toUpperCase())) continue;
    seen.add(text.toUpperCase());
    items.push({ text, magicKey: null });
  }
  return items;
}

async function geocodeAddress(address) {
  const params = new URLSearchParams({
    f: "json",
    SingleLine: address,
    outFields: "*",
    outSR: "4326",
    maxLocations: "5"
  });

  if (selectedMagicKey) params.set("magicKey", selectedMagicKey);

  const data = await requestJSON(`${GEOCODER}/findAddressCandidates?${params}`);
  if (!Array.isArray(data.candidates)) throw new Error("Invalid geocoder response");
  const candidate = data.candidates[0];
  if (!candidate) return null;
  const point = candidate.location;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      Math.abs(point.x) > 180 || Math.abs(point.y) > 90) {
    throw new Error("Invalid geocoder coordinates");
  }

  return candidate;
}

async function queryLayer(url, point, outFields, timeoutMs = REQUEST_TIMEOUT_MS) {
  const geometry = JSON.stringify({
    x: point.x,
    y: point.y,
    spatialReference: { wkid: 4326 }
  });

  const params = new URLSearchParams({
    f: "json",
    where: "1=1",
    geometry,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: outFields.join(","),
    returnGeometry: "false"
  });

  const data = await requestJSON(`${url}/query?${params}`, undefined, timeoutMs);
  if (!Array.isArray(data.features)) throw new Error("Invalid layer response");
  return data.features[0]?.attributes || null;
}

// Warm the external service without blocking address entry or search.
const warmupParams = new URLSearchParams({ f: "json", where: "1=0", returnCountOnly: "true" });
void requestJSON(`${LAYERS.usHouse}/query?${warmupParams}`, undefined, US_HOUSE_TIMEOUT_MS)
  .catch(error => console.debug("U.S. House service warmup failed:", error));

async function queryUSHouse(point) {
  const fields = ["DISTRICT", "CD119FP", "FIRSTNAME", "MIDDLENAME", "LASTNAME", "WEBSITEURL"];
  try {
    return await queryLayer(LAYERS.usHouse, point, fields, US_HOUSE_TIMEOUT_MS);
  } catch (error) {
    console.warn("U.S. House lookup failed; retrying:", error);
    await new Promise(resolve => setTimeout(resolve, 500));
    return queryLayer(LAYERS.usHouse, point, fields, US_HOUSE_TIMEOUT_MS);
  }
}

function valueOrDash(value) {
  if (value === null || value === undefined || String(value).trim() === "") return "—";
  return String(value).trim();
}

function setText(id, value) {
  document.getElementById(id).textContent = valueOrDash(value);
}

function combine(...parts) {
  return parts
    .filter(value => value !== null && value !== undefined && String(value).trim() !== "")
    .map(value => String(value).trim())
    .join(" ") || "—";
}

function renderResults(candidate, data) {
  document.getElementById("matchedAddress").textContent = candidate.address || "Address Found";

  setText("councilDistrict", data.council?.COUNCIL);
  setText("councilMember", data.council?.MEMBER);

  const link = document.getElementById("councilLink");
  const url = data.council?.HYPERLINK;
  if (url && /^https?:\/\//i.test(String(url))) {
    link.href = url;
    link.hidden = false;
  } else {
    link.hidden = true;
    link.removeAttribute("href");
  }

  setText("boccDistrict", data.bocc?.BOCC);
  setText("boccRep", data.bocc?.BOCCREP);
  setText("houseRep", data.house?.HousRepNM);
  setText("senateRep", data.senate?.SenRepNM);
  setText("boeDistrict", data.boe?.BOEDistNO);
  setText("boeRep", data.boe?.BOERepNM);
  setText("usd", combine(data.usd?.USDistNO, data.usd?.DistName));

  const member = valueOrDash(data.usd?.Member);
  const memberDistrict = valueOrDash(data.usd?.USMemDistNO);
  setText("usdMember", member === "—" ? "—" : `${member}${memberDistrict !== "—" ? ` - District ${memberDistrict}` : ""}`);

  const houseDistrict = data.usHouse?.DISTRICT || data.usHouse?.CD119FP;
  setText("usHouseDistrict", houseDistrict ? String(Number(houseDistrict)) : null);
  setText("usHouseRep", combine(data.usHouse?.FIRSTNAME, data.usHouse?.MIDDLENAME, data.usHouse?.LASTNAME));
  setText("usSenator1", KANSAS_SENATORS[0]);
  setText("usSenator2", KANSAS_SENATORS[1]);

  resultsCard.hidden = false;
  resultsCard.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (searchButton.disabled) return;
  hideSuggestions();

  const address = addressInput.value.trim();

  if (!address) {
    setStatus("Please enter an address.", "error");
    return;
  }

  setLoading(true);
  setStatus("Finding address…");
  resultsCard.hidden = true;

  try {
    const candidate = await geocodeAddress(address);

    if (!candidate) {
      setStatus("Address not found. Please try again.", "error");
      return;
    }

    setStatus("Address found. Looking up district information…");

    const point = candidate.location;
    const outcomes = await Promise.allSettled([
      queryLayer(LAYERS.council, point, ["COUNCIL", "MEMBER", "HYPERLINK"]),
      queryLayer(LAYERS.bocc, point, ["BOCC", "BOCCREP"]),
      queryLayer(LAYERS.house, point, ["HousRepNM"]),
      queryLayer(LAYERS.senate, point, ["SenRepNM"]),
      queryLayer(LAYERS.usd, point, ["USDistNO", "DistName", "Member", "USMemDistNO"]),
      queryLayer(LAYERS.boe, point, ["BOEDistNO", "BOERepNM"]),
      queryUSHouse(point)
    ]);

    const keys = ["council", "bocc", "house", "senate", "usd", "boe", "usHouse"];
    const names = ["City Council", "County Commission", "Kansas House", "Kansas Senate", "School District", "Board of Education", "U.S. House"];
    const fields = [["councilDistrict", "councilMember"], ["boccDistrict", "boccRep"], ["houseRep"], ["senateRep"], ["usd", "usdMember"], ["boeDistrict", "boeRep"], ["usHouseDistrict", "usHouseRep"]];
    const data = {};
    const failed = [];
    outcomes.forEach((outcome, index) => {
      data[keys[index]] = outcome.status === "fulfilled" ? outcome.value : null;
      if (outcome.status === "rejected") {
        failed.push(names[index]);
        console.warn(`${names[index]} lookup failed:`, outcome.reason);
      }
    });
    if (failed.length === keys.length) {
      setStatus("Address found, but district services are unavailable. Please try again.", "error");
      return;
    }
    renderResults(candidate, data);
    outcomes.forEach((outcome, index) => {
      if (outcome.status === "rejected") fields[index].forEach(id => setText(id, "Unavailable"));
    });
    if (failed.length) {
      setStatus(`Some results could not be loaded: ${failed.join(", ")}. Please retry. A dash means no matching district or no supplied value.`, "error");
    } else if (Object.values(data).every(value => !value)) {
      setStatus("No matching districts were found for this address.");
    } else {
      setStatus("District information loaded. A dash means no matching district or no supplied value.", "success");
    }
  } catch (error) {
    console.error(error);
    setStatus("We could not complete the search. Please try again.", "error");
  } finally {
    setLoading(false);
  }
});

newSearchButton.addEventListener("click", () => {
  resultsCard.hidden = true;
  setStatus("");
  selectedMagicKey = null;
  hideSuggestions();
  addressInput.value = "";
  addressInput.focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// Theme preference is independent of address searches.
(() => {
  const toggle = document.getElementById("themeToggle");
  const root = document.documentElement;
  const systemTheme = matchMedia("(prefers-color-scheme: dark)");
  let preference = root.dataset.themePreference || "system";
  function syncTheme() {
    root.dataset.themePreference = preference;
    root.dataset.theme = preference === "system" ? (systemTheme.matches ? "dark" : "light") : preference;
    toggle.value = preference;
  }
  toggle.addEventListener("change", () => {
    preference = toggle.value;
    try { localStorage.setItem("wichita-checker-theme", preference); } catch (_) {}
    syncTheme();
  });
  if (systemTheme.addEventListener) systemTheme.addEventListener("change", syncTheme);
  else systemTheme.addListener(syncTheme);
  syncTheme();
})();
