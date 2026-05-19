// ─── Global State ────────────────────────────────────────────────────────────
let viewer;
let currentLayerType = 'VIIRS_SNPP_CorrectedReflectance_TrueColor';
let currentSelectedDate = '';

// Animation state
let isPlaying = false;
let animationTimer = null;
let animationDates = [];   // All dates in the selected range
let animationIndex = 0;    // Current position in the range

// Live state
let isLive = true;
let liveRefreshTimer = null;

// Rolling buffer: keeps at most BUFFER_SIZE layers loaded at once
const BUFFER_SIZE = 10;
let buffer = [];           // [{date, layer}]
let activeLayer = null;    // The currently visible layer

// Speed map: ms per frame (lower = faster)
const SPEED_MAP = { 1: 3000, 2: 2000, 3: 1200, 4: 700, 5: 350 };

// ─── DOM Elements ─────────────────────────────────────────────────────────────
const timeDisplay = document.getElementById('timestamp');
const datePicker = document.getElementById('historyDatePicker');
const startDatePicker = document.getElementById('startDatePicker');
const endDatePicker = document.getElementById('endDatePicker');
const playBtn = document.getElementById('playBtn');
const playIcon = document.getElementById('playIcon');
const pauseIcon = document.getElementById('pauseIcon');
const speedSlider = document.getElementById('speedSlider');
const speedLabel = document.getElementById('speedLabel');

// ─── Overpass / Update times ──────────────────────────────────────────────────
const LAYER_CONFIG = {
    'VIIRS_SNPP_CorrectedReflectance_TrueColor': { label: 'Zilnic (~13:30)' },
    'VIIRS_NOAA20_CorrectedReflectance_TrueColor': { label: 'Zilnic (~13:30)' },
    'MODIS_Terra_CorrectedReflectance_TrueColor': { label: 'Zilnic (~11:00)' },
    'MODIS_Aqua_CorrectedReflectance_TrueColor': { label: 'Zilnic (~13:30)' }
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function addDays(dateStr, n) {
    const d = new Date(dateStr);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().split('T')[0];
}

function buildDateRange(start, end) {
    const dates = [];
    let cur = start;
    while (cur <= end) {
        dates.push(cur);
        cur = addDays(cur, 1);
    }
    return dates;
}

function getLatestTime(layerType) {
    // For polar satellites, the latest data is usually for the current UTC day.
    // However, it might take a few hours to process, so we return the current date.
    // The loadDate error handler will fall back to yesterday if today is missing.
    return new Date().toISOString().split('T')[0];
}

function createProvider(timeStr) {
    const config = LAYER_CONFIG[currentLayerType];
    const maxLvl = 9;
    const tms = `GoogleMapsCompatible_Level${maxLvl}`;

    return new Cesium.WebMapTileServiceImageryProvider({
        url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/wmts.cgi',
        layer: currentLayerType,
        style: 'default',
        format: currentLayerType.includes('DayNightBand') ? 'image/png' : 'image/jpeg',
        tileMatrixSetID: tms,
        maximumLevel: maxLvl,
        credit: 'NASA EOSDIS GIBS',
        dimensions: { Time: timeStr }
    });
}

function addLayerHidden(dateStr) {
    const layer = viewer.imageryLayers.addImageryProvider(createProvider(dateStr));
    layer.alpha = 0.01; // > 0 forces tile prefetch
    layer.show = true;
    return layer;
}

let currentFadeTimer = null;
let fallbackCount = 0;

// ─── Single-date load (for the manual date picker) ────────────────────────────
function loadDate(timeStr, isQuiet = false) {
    if (!isQuiet) fallbackCount = 0; // Reset fallback count on manual or live refresh loads

    if (currentFadeTimer) {
        clearInterval(currentFadeTimer);
        currentFadeTimer = null;
    }

    const config = LAYER_CONFIG[currentLayerType];
    const displayLabel = config ? config.label : '';
    
    if (!isQuiet) {
        const displayTime = (isLive && config?.type === 'geo') ? 'ULTIMUL DISPONIBIL' : timeStr.replace('T', ' ').replace('Z', '');
        timeDisplay.textContent = `${displayTime} ${displayLabel}`;
    }
    
    if (!isLive) datePicker.value = timeStr.split('T')[0];

    const provider = createProvider(timeStr);
    const newLayer = viewer.imageryLayers.addImageryProvider(provider);
    newLayer.alpha = 0;

    let fallbackTriggered = false;

    // Handle tile errors
    provider.errorEvent.addEventListener((error) => {
        if (isLive && !fallbackTriggered) {
            fallbackTriggered = true;
            const currentDate = timeStr.split('T')[0];
            const yesterday = addDays(currentDate, -1);
            
            if (fallbackCount < 5) {
                fallbackCount++;
                console.log(`Failed to load tiles for ${currentDate}, falling back to ${yesterday} (attempt ${fallbackCount}/5)`);
                loadDate(yesterday, true);
            } else {
                console.warn(`Max fallback attempts reached (5 days). No satellite data found.`);
            }
        }
    });

    let alpha = 0;
    currentFadeTimer = setInterval(() => {
        alpha = Math.min(alpha + 0.1, 1.0);
        newLayer.alpha = alpha;
        
        if (alpha >= 1.0) {
            clearInterval(currentFadeTimer);
            currentFadeTimer = null;
            
            const layers = viewer.imageryLayers;
            for (let i = 0; i < layers.length; i++) {
                const layer = layers.get(i);
                if (layer !== newLayer) {
                    layers.remove(layer);
                    i--;
                }
            }
            activeLayer = newLayer;
        }
    }, 20);
}

// ─── Rolling-buffer animation ─────────────────────────────────────────────────
const MAX_PRELOAD = 31; // If range is <= 31 days, load everything instantly like before

function ensureBuffer() {
    const totalDays = animationDates.length;
    const windowSize = totalDays <= MAX_PRELOAD ? totalDays : BUFFER_SIZE;

    // Fill the buffer
    for (let ahead = 0; ahead < windowSize; ahead++) {
        let idx = animationIndex + ahead;
        if (idx >= totalDays) {
            if (totalDays <= MAX_PRELOAD) {
                idx = idx % totalDays; // wrap around and preload the whole loop
            } else {
                break; // don't wrap around if we are streaming a huge range
            }
        }
        
        const date = animationDates[idx];
        if (!buffer.find(b => b.date === date)) {
            buffer.push({ date, layer: addLayerHidden(date) });
        }
    }
}

function pruneBuffer() {
    const totalDays = animationDates.length;
    if (totalDays <= MAX_PRELOAD) {
        // DO NOT PRUNE! Keep all layers in memory for instant 0-lag loops just like before.
        return;
    }

    // Only prune if we have a massive range (e.g. years)
    const toKeep = [];
    for (const entry of buffer) {
        const idx = animationDates.indexOf(entry.date);
        if (idx >= animationIndex - 2 && idx < animationIndex + BUFFER_SIZE + 2) {
            toKeep.push(entry);
        } else {
            if (entry.layer !== activeLayer) {
                viewer.imageryLayers.remove(entry.layer);
            }
        }
    }
    buffer = toKeep;
}

function showBufferedFrame(dateStr) {
    timeDisplay.textContent = `Data: ${dateStr}`;
    datePicker.value = dateStr;

    const entry = buffer.find(b => b.date === dateStr);
    if (!entry) return; // Not loaded yet, skip frame

    const newLayer = entry.layer;
    viewer.imageryLayers.raiseToTop(newLayer);

    const prevLayer = activeLayer && activeLayer !== newLayer ? activeLayer : null;

    let alpha = 0.01;
    const t = setInterval(() => {
        alpha = Math.min(alpha + 0.06, 1.0);
        newLayer.alpha = alpha;
        if (prevLayer) prevLayer.alpha = Math.max(1.0 - alpha, 0.01);
        if (alpha >= 1.0) {
            clearInterval(t);
            if (prevLayer) prevLayer.alpha = 0.01;
            activeLayer = newLayer;
        }
    }, 16);
}

function animationTick() {
    if (!isPlaying) return;

    const date = animationDates[animationIndex];
    showBufferedFrame(date);

    animationIndex++;
    if (animationIndex >= animationDates.length) {
        animationIndex = 0; // Loop
    }

    ensureBuffer();
    pruneBuffer();
}

function startAnimation() {
    const start = startDatePicker.value;
    const end = endDatePicker.value;

    if (!start || !end || start > end) {
        alert('Selectează o dată de început și de sfârșit valide!');
        return;
    }

    stopAnimation(false); // Stop but don't clear buffer if same range
    animationDates = buildDateRange(start, end);
    animationIndex = 0;
    buffer = [];

    isPlaying = true;
    playIcon.style.display = 'none';
    pauseIcon.style.display = 'inline';

    ensureBuffer(); // Pre-load first batch

    const speed = SPEED_MAP[parseInt(speedSlider.value)] || 1200;
    animationTimer = setInterval(animationTick, speed);
}

function stopAnimation(clearState = true) {
    if (animationTimer) {
        clearInterval(animationTimer);
        animationTimer = null;
    }
    isPlaying = false;
    playIcon.style.display = 'inline';
    pauseIcon.style.display = 'none';
}

function togglePlay() {
    if (isPlaying) {
        stopAnimation();
    } else {
        setLive(false);
        startAnimation();
    }
}

// ─── Live Mode ────────────────────────────────────────────────────────────────
function setLive(active) {
    isLive = active;
    if (active) {
        stopAnimation();
        refreshLive();
        // Set refresh timer every minute
        if (!liveRefreshTimer) {
            liveRefreshTimer = setInterval(refreshLive, 60000);
        }
    } else {
        if (liveRefreshTimer) {
            clearInterval(liveRefreshTimer);
            liveRefreshTimer = null;
        }
    }
}

function refreshLive() {
    if (!isLive) return;
    const latest = getLatestTime(currentLayerType);
    if (currentSelectedDate !== latest) {
        currentSelectedDate = latest;
        loadDate(latest);
    }
}

// ─── Init ─────────────────────────────────────────────────────────────────────
function initMap() {
    const today = new Date().toISOString().split('T')[0];
    const defaultDate = today; 
    const weekAgo = addDays(defaultDate, -7);

    datePicker.value = defaultDate;
    datePicker.max = defaultDate;
    datePicker.min = '2012-05-08';

    startDatePicker.value = weekAgo;
    startDatePicker.max = defaultDate;
    startDatePicker.min = '2012-05-08';

    endDatePicker.value = defaultDate;
    endDatePicker.max = defaultDate;
    endDatePicker.min = '2012-05-08';

    const select = document.getElementById('satelliteSelect');
    if (select) currentLayerType = select.value;

    viewer = new Cesium.Viewer('cesiumContainer', {
        animation: false,
        baseLayerPicker: false,
        fullscreenButton: false,
        geocoder: false,
        homeButton: false,
        infoBox: false,
        sceneModePicker: false,
        selectionIndicator: false,
        timeline: false,
        navigationHelpButton: false,
        navigationInstructionsInitiallyVisible: false,
        baseLayer: false,
        requestRenderMode: true
    });

    if (!Cesium.Ion.defaultAccessToken) {
        viewer._cesiumWidget._creditContainer.style.display = 'none';
    }

    viewer.scene.globe.enableLighting = false;
    viewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(20.0, 45.0, 10000000) // Zoomed in a bit more on Europe by default
    });

    setupEventListeners();
    setLive(true); // Start in LIVE mode
}

// ─── Event Listeners ──────────────────────────────────────────────────────────
function setupEventListeners() {
    // Single date picker
    datePicker.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val) {
            const year = parseInt(val.split('-')[0]);
            if (isNaN(year) || year < 2000 || year > new Date().getFullYear() + 1) {
                return; // Ignore incomplete or invalid keyboard year input
            }
            stopAnimation();
            currentSelectedDate = val;
            loadDate(currentSelectedDate);
        }
    });

    // Play/Pause
    playBtn.addEventListener('click', togglePlay);

    // Speed slider
    speedSlider.addEventListener('input', (e) => {
        speedLabel.textContent = `Viteză: ${e.target.value}`;
        if (isPlaying) {
            // Restart with new speed
            clearInterval(animationTimer);
            const speed = SPEED_MAP[parseInt(e.target.value)] || 1200;
            animationTimer = setInterval(animationTick, speed);
        }
    });

    // Satellite selector
    const satelliteSelect = document.getElementById('satelliteSelect');
    if (satelliteSelect) {
        satelliteSelect.addEventListener('change', (e) => {
            currentLayerType = e.target.value;
            stopAnimation();
            buffer.forEach(b => viewer.imageryLayers.remove(b.layer));
            buffer = [];

            // Update date constraints based on satellite age
            if (currentLayerType.includes('Terra')) {
                datePicker.min = startDatePicker.min = endDatePicker.min = '2000-02-24';
            } else if (currentLayerType.includes('Aqua')) {
                datePicker.min = startDatePicker.min = endDatePicker.min = '2002-07-04';
            } else {
                datePicker.min = startDatePicker.min = endDatePicker.min = '2012-05-08';
            }
            
            if (isLive) {
                refreshLive();
            } else {
                loadDate(currentSelectedDate);
            }
        });
    }

    // Zoom
    const zoomInBtn = document.getElementById('zoomInBtn');
    const zoomOutBtn = document.getElementById('zoomOutBtn');
    if (zoomInBtn) zoomInBtn.addEventListener('click', () => viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.3));
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => viewer.camera.zoomOut(viewer.camera.positionCartographic.height * 0.3));
}

document.addEventListener('DOMContentLoaded', initMap);
