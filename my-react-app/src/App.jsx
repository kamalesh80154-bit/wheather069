import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const API_BASE_URL = '';
const DEFAULT_CITIES = ['San Francisco', 'London', 'Tokyo', 'New York'];

const STORAGE_KEYS = {
  TEMP_UNIT: 'weather_temp_unit',
  WIND_UNIT: 'weather_wind_unit',
  SAVED_CITIES: 'weather_saved_cities',
  PINNED_CITY: 'weather_pinned_city',
};

function readStorage(key, fallback) {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function readCitiesStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.SAVED_CITIES);
    if (!raw) return DEFAULT_CITIES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string' && item.trim())) {
      return parsed;
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_CITIES;
}

function convertTemp(tempC, unit) {
  if (tempC === null || tempC === undefined || Number.isNaN(tempC)) return null;
  return unit === 'F' ? (tempC * 9) / 5 + 32 : tempC;
}

function formatTemp(tempC, unit) {
  const val = convertTemp(tempC, unit);
  if (val === null) return '--';
  return Math.round(val);
}

function convertWind(windKmh, unit) {
  if (windKmh === null || windKmh === undefined || Number.isNaN(windKmh)) return null;
  return unit === 'mph' ? windKmh * 0.621371 : windKmh;
}

function formatWind(windKmh, unit) {
  const val = convertWind(windKmh, unit);
  if (val === null) return '--';
  return Number(val.toFixed(1));
}

function formatTime(date) {
  if (!date) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getThemeFromWeather(condition = '', weatherCode = 0) {
  const text = condition.toLowerCase();
  if (text.includes('thunder') || text.includes('storm') || weatherCode >= 95) {
    return 'stormy';
  }
  if (
    text.includes('snow') ||
    text.includes('sleet') ||
    text.includes('ice') ||
    (weatherCode >= 71 && weatherCode <= 77) ||
    weatherCode === 85 ||
    weatherCode === 86
  ) {
    return 'snowy';
  }
  if (
    text.includes('rain') ||
    text.includes('drizzle') ||
    text.includes('shower') ||
    (weatherCode >= 51 && weatherCode <= 67) ||
    (weatherCode >= 80 && weatherCode <= 82)
  ) {
    return 'rainy';
  }
  if (
    text.includes('cloud') ||
    text.includes('overcast') ||
    text.includes('fog') ||
    text.includes('mist') ||
    (weatherCode >= 1 && weatherCode <= 48)
  ) {
    return 'cloudy';
  }
  if (text.includes('night')) {
    return 'night';
  }
  return 'sunny';
}

function getHumidityInfo(humidity) {
  const clamped = Math.max(0, Math.min(100, Number(humidity) || 0));
  if (clamped < 30) {
    return {
      level: 'Dry',
      tone: 'dry',
      summary: 'Low relative moisture; air may feel crisp and dry.',
      percent: clamped,
    };
  }
  if (clamped <= 60) {
    return {
      level: 'Comfortable',
      tone: 'comfort',
      summary: 'Balanced relative moisture within the ideal comfort band (30%–60%).',
      percent: clamped,
    };
  }
  if (clamped <= 75) {
    return {
      level: 'Humid',
      tone: 'humid',
      summary: 'Elevated moisture; air feels noticeably heavier and warmer.',
      percent: clamped,
    };
  }
  return {
    level: 'Very Humid',
    tone: 'muggy',
    summary: 'High moisture saturation; evaporation slows and air feels muggy.',
    percent: clamped,
  };
}

function getBeaufortInfo(windKmh) {
  const speed = Math.max(0, Number(windKmh) || 0);
  const scale = [
    { max: 1, force: 0, label: 'Calm', detail: 'Still air; smoke rises vertically.' },
    { max: 5, force: 1, label: 'Light Air', detail: 'Barely perceptible drift; smoke drifts slowly.' },
    { max: 11, force: 2, label: 'Light Breeze', detail: 'Wind felt on exposed skin; leaves rustle gently.' },
    { max: 19, force: 3, label: 'Gentle Breeze', detail: 'Leaves and small twigs stay in constant motion.' },
    { max: 28, force: 4, label: 'Moderate Breeze', detail: 'Small branches move; dust and loose paper lift.' },
    { max: 38, force: 5, label: 'Fresh Breeze', detail: 'Small leafy trees sway; crested wavelets form.' },
    { max: 49, force: 6, label: 'Strong Breeze', detail: 'Large branches in motion; umbrellas difficult to hold.' },
    { max: 61, force: 7, label: 'Near Gale', detail: 'Whole trees sway; walking against wind takes effort.' },
    { max: 74, force: 8, label: 'Gale', detail: 'Twigs break off trees; progress on foot impeded.' },
    { max: 88, force: 9, label: 'Strong Gale', detail: 'Slight structural impacts possible on exposed roofs.' },
    { max: 102, force: 10, label: 'Storm', detail: 'Trees uprooted; considerable structural stress.' },
    { max: 117, force: 11, label: 'Violent Storm', detail: 'Widespread wind damage across exposed areas.' },
    { max: Infinity, force: 12, label: 'Hurricane Force', detail: 'Extreme sustained wind force.' },
  ];
  return scale.find((entry) => speed <= entry.max) || scale[scale.length - 1];
}

function getPrecipitationInfo(precipMm) {
  const mm = Math.max(0, Number(precipMm) || 0);
  const inches = (mm * 0.0393701).toFixed(2);
  if (mm === 0) {
    return {
      level: 'Dry',
      tier: 0,
      fillPercent: 4,
      inches,
      summary: 'No measurable precipitation currently recorded (0.0 mm).',
    };
  }
  if (mm < 2.5) {
    return {
      level: 'Light',
      tier: 1,
      fillPercent: Math.max(18, Math.min(40, (mm / 2.5) * 40)),
      inches,
      summary: 'Light liquid accumulation (< 2.5 mm); damp ground and gentle drizzle.',
    };
  }
  if (mm < 7.6) {
    return {
      level: 'Moderate',
      tier: 2,
      fillPercent: Math.max(45, Math.min(72, 40 + ((mm - 2.5) / 5.1) * 32)),
      inches,
      summary: 'Moderate precipitation (2.5–7.5 mm); steady rainfall and surface runoff.',
    };
  }
  return {
    level: 'Heavy',
    tier: 3,
    fillPercent: Math.min(100, 75 + Math.min(25, (mm - 7.6) * 2)),
    inches,
    summary: 'Heavy precipitation (>= 7.6 mm); rapid accumulation and reduced visibility.',
  };
}

const WMO_CODES = {
  0: { group: 'Clear', title: 'Clear Sky', detail: 'WMO 00: Unobstructed sky with minimal or no cloud cover.' },
  1: { group: 'Fair', title: 'Mainly Clear', detail: 'WMO 01: Mostly clear sky with scattered fair-weather clouds.' },
  2: { group: 'Cloudy', title: 'Partly Cloudy', detail: 'WMO 02: Moderate cloud coverage alternating with bright intervals.' },
  3: { group: 'Cloudy', title: 'Overcast', detail: 'WMO 03: Continuous cloud layer spanning the sky dome.' },
  45: { group: 'Fog', title: 'Fog', detail: 'WMO 45: Suspended surface water droplets lowering horizontal visibility.' },
  48: { group: 'Fog', title: 'Depositing Rime Fog', detail: 'WMO 48: Supercooled fog droplets freezing onto cold exposed surfaces.' },
  51: { group: 'Drizzle', title: 'Light Drizzle', detail: 'WMO 51: Fine, closely spaced droplets falling gently.' },
  53: { group: 'Drizzle', title: 'Moderate Drizzle', detail: 'WMO 53: Steady fine drizzle creating damp surfaces.' },
  55: { group: 'Drizzle', title: 'Dense Drizzle', detail: 'WMO 55: Thick, persistent fine droplet precipitation.' },
  56: { group: 'Freezing', title: 'Light Freezing Drizzle', detail: 'WMO 56: Supercooled drizzle freezing lightly on contact.' },
  57: { group: 'Freezing', title: 'Dense Freezing Drizzle', detail: 'WMO 57: Heavy supercooled drizzle forming glaze ice.' },
  61: { group: 'Rain', title: 'Slight Rain', detail: 'WMO 61: Light continuous liquid rainfall.' },
  63: { group: 'Rain', title: 'Moderate Rain', detail: 'WMO 63: Steady rainfall from stratified cloud layers.' },
  65: { group: 'Rain', title: 'Heavy Rain', detail: 'WMO 65: Intense continuous rainfall with high liquid accumulation.' },
  66: { group: 'Freezing', title: 'Light Freezing Rain', detail: 'WMO 66: Liquid rain freezing lightly upon surface contact.' },
  67: { group: 'Freezing', title: 'Heavy Freezing Rain', detail: 'WMO 67: Heavy rain freezing into surface ice buildup.' },
  71: { group: 'Snow', title: 'Slight Snowfall', detail: 'WMO 71: Light crystalline snow precipitation.' },
  73: { group: 'Snow', title: 'Moderate Snowfall', detail: 'WMO 73: Steady snowfall accumulating on ground surfaces.' },
  75: { group: 'Snow', title: 'Heavy Snowfall', detail: 'WMO 75: Dense snowfall with rapid surface accumulation.' },
  77: { group: 'Snow', title: 'Snow Grains', detail: 'WMO 77: Very small, opaque white frozen ice particles.' },
  80: { group: 'Showers', title: 'Slight Rain Showers', detail: 'WMO 80: Brief convective rain bursts of light intensity.' },
  81: { group: 'Showers', title: 'Moderate Rain Showers', detail: 'WMO 81: Convective rainfall bursts with shifting intensity.' },
  82: { group: 'Showers', title: 'Violent Rain Showers', detail: 'WMO 82: Intense convective downpour bursts.' },
  85: { group: 'Snow', title: 'Slight Snow Showers', detail: 'WMO 85: Brief light convective snowfall.' },
  86: { group: 'Snow', title: 'Heavy Snow Showers', detail: 'WMO 86: Intense convective snow bursts.' },
  95: { group: 'Storm', title: 'Thunderstorm', detail: 'WMO 95: Convective storm producing lightning and thunder.' },
  96: { group: 'Storm', title: 'Thunderstorm w/ Hail', detail: 'WMO 96: Convective thunderstorm accompanied by slight hail.' },
  99: { group: 'Storm', title: 'Severe Hail Thunderstorm', detail: 'WMO 99: Severe thunderstorm with heavy hailstones.' },
};

function getWmoInfo(code, condition) {
  const num = Number(code);
  if (WMO_CODES[num]) {
    return WMO_CODES[num];
  }
  return {
    group: getThemeFromWeather(condition, num).toUpperCase(),
    title: condition || 'Observed Weather',
    detail: `WMO ${Number.isFinite(num) ? num : '--'}: Standard World Meteorological Organization surface condition code.`,
  };
}

function toDMS(decimal, isLat) {
  const abs = Math.abs(decimal);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  const dir = isLat ? (decimal >= 0 ? 'N' : 'S') : (decimal >= 0 ? 'E' : 'W');
  return `${deg}° ${min}' ${sec}" ${dir}`;
}

function formatCoordCompact(lat, lon) {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`;
}

function AtmosphereBackground({ theme }) {
  return (
    <div className={`atmosphere-layer atmosphere-${theme}`} aria-hidden="true">
      <div className="atmo-orb atmo-orb-primary" />
      <div className="atmo-orb atmo-orb-secondary" />

      {theme === 'sunny' && (
        <div className="atmo-sun-rays">
          <div className="sun-halo" />
          <div className="sun-beam sun-beam-1" />
          <div className="sun-beam sun-beam-2" />
        </div>
      )}

      {(theme === 'cloudy' || theme === 'rainy' || theme === 'stormy') && (
        <div className="atmo-clouds">
          <svg className="atmo-cloud cloud-1" viewBox="0 0 220 90" fill="none">
            <path
              d="M42 74h136a24 24 0 0 0 4-47.6A34 34 0 0 0 116 18a28 28 0 0 0-50 13A22 22 0 0 0 42 74Z"
              fill="currentColor"
            />
          </svg>
          <svg className="atmo-cloud cloud-2" viewBox="0 0 220 90" fill="none">
            <path
              d="M42 74h136a24 24 0 0 0 4-47.6A34 34 0 0 0 116 18a28 28 0 0 0-50 13A22 22 0 0 0 42 74Z"
              fill="currentColor"
            />
          </svg>
          <svg className="atmo-cloud cloud-3" viewBox="0 0 220 90" fill="none">
            <path
              d="M42 74h136a24 24 0 0 0 4-47.6A34 34 0 0 0 116 18a28 28 0 0 0-50 13A22 22 0 0 0 42 74Z"
              fill="currentColor"
            />
          </svg>
        </div>
      )}

      {(theme === 'rainy' || theme === 'stormy') && (
        <div className="atmo-rain">
          {Array.from({ length: 16 }).map((_, idx) => (
            <span
              key={idx}
              className="rain-streak"
              style={{
                left: `${(idx * 6.4 + 2) % 98}%`,
                animationDelay: `${(idx * 0.19) % 1.4}s`,
                animationDuration: `${0.75 + (idx % 4) * 0.14}s`,
              }}
            />
          ))}
          {theme === 'stormy' && <div className="storm-flash" />}
        </div>
      )}

      {theme === 'snowy' && (
        <div className="atmo-snow">
          {Array.from({ length: 18 }).map((_, idx) => (
            <span
              key={idx}
              className="snow-flake"
              style={{
                left: `${(idx * 5.7 + 3) % 97}%`,
                width: `${4 + (idx % 3) * 2}px`,
                height: `${4 + (idx % 3) * 2}px`,
                animationDelay: `${(idx * 0.35) % 3}s`,
                animationDuration: `${4.5 + (idx % 5) * 0.8}s`,
              }}
            />
          ))}
        </div>
      )}

      {theme === 'night' && (
        <div className="atmo-stars">
          {Array.from({ length: 20 }).map((_, idx) => (
            <span
              key={idx}
              className="star-dot"
              style={{
                left: `${(idx * 17 + 7) % 96}%`,
                top: `${(idx * 13 + 5) % 58}%`,
                animationDelay: `${(idx * 0.28) % 2.8}s`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function WeatherIcon({ type, size = 32, animated = false }) {
  const cls = animated ? `weather-svg weather-svg-${type}` : 'weather-svg';

  if (type === 'sunny') {
    return (
      <svg className={cls} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle className="svg-sun-core" cx="32" cy="32" r="14" fill="#FBBF24" />
        <g className="svg-sun-rays" stroke="#FCD34D" strokeWidth="3.5" strokeLinecap="round">
          <line x1="32" y1="6" x2="32" y2="12" />
          <line x1="32" y1="52" x2="32" y2="58" />
          <line x1="6" y1="32" x2="12" y2="32" />
          <line x1="52" y1="32" x2="58" y2="32" />
          <line x1="13.6" y1="13.6" x2="17.8" y2="17.8" />
          <line x1="46.2" y1="46.2" x2="50.4" y2="50.4" />
          <line x1="50.4" y1="13.6" x2="46.2" y2="17.8" />
          <line x1="17.8" y1="46.2" x2="13.6" y2="50.4" />
        </g>
      </svg>
    );
  }

  if (type === 'rainy') {
    return (
      <svg className={cls} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          className="svg-cloud-body"
          d="M20 40h25a10 10 0 0 0 1.5-19.88A14 14 0 0 0 19.2 17.5 11 11 0 0 0 20 40Z"
          fill="#94A3B8"
        />
        <g className="svg-rain-drops" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round">
          <line className="drop-1" x1="22" y1="46" x2="19" y2="54" />
          <line className="drop-2" x1="32" y1="46" x2="29" y2="54" />
          <line className="drop-3" x1="42" y1="46" x2="39" y2="54" />
        </g>
      </svg>
    );
  }

  if (type === 'stormy') {
    return (
      <svg className={cls} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          className="svg-cloud-body"
          d="M19 38h26a9.5 9.5 0 0 0 1.5-18.88A13.5 13.5 0 0 0 19.5 16.5 10.5 10.5 0 0 0 19 38Z"
          fill="#64748B"
        />
        <path className="svg-bolt" d="M34 38l-6 11h6l-3 10 11-14h-6l4-7h-6Z" fill="#FBBF24" />
      </svg>
    );
  }

  if (type === 'snowy') {
    return (
      <svg className={cls} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          className="svg-cloud-body"
          d="M20 38h25a10 10 0 0 0 1.5-19.88A14 14 0 0 0 19.2 15.5 11 11 0 0 0 20 38Z"
          fill="#CBD5E1"
        />
        <g className="svg-snow-dots" fill="#E0F2FE">
          <circle className="flake-1" cx="22" cy="48" r="2.8" />
          <circle className="flake-2" cx="32" cy="52" r="2.8" />
          <circle className="flake-3" cx="42" cy="47" r="2.8" />
        </g>
      </svg>
    );
  }

  if (type === 'night') {
    return (
      <svg className={cls} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M42.5 39.5A16 16 0 0 1 24.5 21.5a15.9 15.9 0 0 1 2.1-7.9A17 17 0 1 0 50.4 37.4a15.9 15.9 0 0 1-7.9 2.1Z"
          fill="#A5B4FC"
        />
        <circle cx="48" cy="16" r="2" fill="#E0E7FF" />
      </svg>
    );
  }

  return (
    <svg className={cls} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle className="svg-sun-core" cx="24" cy="24" r="10" fill="#FBBF24" />
      <path
        className="svg-cloud-body"
        d="M20 46h26a10 10 0 0 0 1.5-19.88A14 14 0 0 0 20.2 23.5 11 11 0 0 0 20 46Z"
        fill="#CBD5E1"
      />
    </svg>
  );
}

function MiniMapPreview({ latitude, longitude }) {
  const x = ((longitude + 180) / 360) * 120;
  const y = ((90 - latitude) / 180) * 60;
  return (
    <svg className="coord-map-svg" viewBox="0 0 120 60" aria-hidden="true">
      <rect x="0.5" y="0.5" width="119" height="59" rx="8" fill="rgba(15, 23, 42, 0.55)" stroke="rgba(148, 163, 184, 0.25)" />
      <line x1="0" y1="30" x2="120" y2="30" stroke="rgba(148, 163, 184, 0.2)" strokeDasharray="3 3" />
      <line x1="60" y1="0" x2="60" y2="60" stroke="rgba(148, 163, 184, 0.2)" strokeDasharray="3 3" />
      <line x1="30" y1="0" x2="30" y2="60" stroke="rgba(148, 163, 184, 0.1)" />
      <line x1="90" y1="0" x2="90" y2="60" stroke="rgba(148, 163, 184, 0.1)" />
      <circle cx={x} cy={y} r="7" fill="rgba(56, 189, 248, 0.28)" className="coord-pulse" />
      <circle cx={x} cy={y} r="3" fill="#38bdf8" stroke="#f8fafc" strokeWidth="1" />
    </svg>
  );
}

export default function App() {
  const [savedCities, setSavedCities] = useState(readCitiesStorage);
  const [pinnedCity, setPinnedCity] = useState(() => readStorage(STORAGE_KEYS.PINNED_CITY, ''));
  const [selectedCity, setSelectedCity] = useState(() => {
    const cities = readCitiesStorage();
    const pinned = readStorage(STORAGE_KEYS.PINNED_CITY, '');
    if (pinned && cities.some((c) => c.toLowerCase() === pinned.toLowerCase())) {
      return cities.find((c) => c.toLowerCase() === pinned.toLowerCase());
    }
    return cities[0] || 'San Francisco';
  });

  const [tempUnit, setTempUnit] = useState(() => {
    const stored = readStorage(STORAGE_KEYS.TEMP_UNIT, 'C');
    return stored === 'F' ? 'F' : 'C';
  });
  const [windUnit, setWindUnit] = useState(() => {
    const stored = readStorage(STORAGE_KEYS.WIND_UNIT, 'kmh');
    return stored === 'mph' ? 'mph' : 'kmh';
  });

  const [viewMode, setViewMode] = useState('single'); // 'single' | 'compare'
  const [compareSort, setCompareSort] = useState('saved'); // 'saved' | 'temp-desc' | 'temp-asc' | 'wind-desc' | 'humidity-desc' | 'precip-desc'
  const [compareMetric, setCompareMetric] = useState('temperature'); // 'temperature' | 'humidity' | 'wind_speed' | 'precipitation'

  const [weatherData, setWeatherData] = useState(null);
  const [lastValidCity, setLastValidCity] = useState('San Francisco');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [expandedCards, setExpandedCards] = useState({ humidity: true });
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Compare mode states
  const [compareResults, setCompareResults] = useState({});
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareUpdated, setCompareUpdated] = useState(null);
  const [compareSearchError, setCompareSearchError] = useState('');
  const [compareRefreshTick, setCompareRefreshTick] = useState(0);

  const copyTimerRef = useRef(null);

  // Persist user preferences
  useEffect(() => {
    writeStorage(STORAGE_KEYS.TEMP_UNIT, tempUnit);
  }, [tempUnit]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.WIND_UNIT, windUnit);
  }, [windUnit]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.SAVED_CITIES, JSON.stringify(savedCities));
  }, [savedCities]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.PINNED_CITY, pinnedCity || null);
  }, [pinnedCity]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const addCityIfMissing = useCallback((cityName) => {
    if (!cityName) return;
    setSavedCities((prev) => {
      if (prev.some((c) => c.toLowerCase() === cityName.toLowerCase())) {
        return prev;
      }
      return [...prev, cityName];
    });
  }, []);

  // Single city fetch
  useEffect(() => {
    if (viewMode !== 'single' || !selectedCity) return;

    const controller = new AbortController();

    async function fetchWeather() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/weather?city=${encodeURIComponent(selectedCity)}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `Error ${response.status}: Could not fetch weather for "${selectedCity}"`);
        }

        const data = await response.json();
        setWeatherData(data);
        setLastUpdated(new Date());
        const canonical = data.city || selectedCity;
        setLastValidCity(canonical);
        addCityIfMissing(canonical);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Failed to connect to weather backend.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchWeather();
    return () => controller.abort();
  }, [selectedCity, refreshTick, viewMode, addCityIfMissing]);

  // Compare cities parallel fetch
  useEffect(() => {
    if (viewMode !== 'compare') return;
    if (savedCities.length === 0) {
      setCompareResults({});
      setCompareLoading(false);
      return;
    }

    const controller = new AbortController();

    async function fetchAllSaved() {
      setCompareLoading(true);

      const entries = await Promise.all(
        savedCities.map(async (city) => {
          try {
            const response = await fetch(
              `${API_BASE_URL}/api/weather?city=${encodeURIComponent(city)}`,
              { signal: controller.signal }
            );
            if (!response.ok) {
              const errData = await response.json().catch(() => ({}));
              throw new Error(errData.detail || `Error ${response.status}`);
            }
            const data = await response.json();
            return [city, { status: 'ok', data, error: '' }];
          } catch (err) {
            if (err.name === 'AbortError') {
              return [city, { status: 'aborted', data: null, error: '' }];
            }
            return [city, { status: 'error', data: null, error: err.message || 'Fetch failed' }];
          }
        })
      );

      if (!controller.signal.aborted) {
        const nextMap = {};
        for (const [city, result] of entries) {
          if (result.status !== 'aborted') {
            nextMap[city] = result;
          }
        }
        setCompareResults(nextMap);
        setCompareUpdated(new Date());
        setCompareLoading(false);
      }
    }

    fetchAllSaved();
    return () => controller.abort();
  }, [viewMode, savedCities, compareRefreshTick]);

  // Order saved cities with pinned city first for clean pills bar
  const orderedCities = useMemo(() => {
    if (!pinnedCity) return savedCities;
    const pinnedIdx = savedCities.findIndex((c) => c.toLowerCase() === pinnedCity.toLowerCase());
    if (pinnedIdx <= 0) return savedCities;
    const pinnedItem = savedCities[pinnedIdx];
    return [pinnedItem, ...savedCities.filter((_, i) => i !== pinnedIdx)];
  }, [savedCities, pinnedCity]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    setSearchQuery('');

    if (viewMode === 'single') {
      if (trimmed.toLowerCase() === selectedCity.toLowerCase()) {
        setRefreshTick((t) => t + 1);
      } else {
        setSelectedCity(trimmed);
      }
      return;
    }

    // Compare mode search: validate city via API, then add to savedCities
    setCompareSearchError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/weather?city=${encodeURIComponent(trimmed)}`);
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || `Could not find weather for "${trimmed}"`);
      }
      const data = await response.json();
      const canonical = data.city || trimmed;
      addCityIfMissing(canonical);
      setCompareResults((prev) => ({
        ...prev,
        [canonical]: { status: 'ok', data, error: '' },
      }));
      setCompareUpdated(new Date());
    } catch (err) {
      setCompareSearchError(err.message || `Could not fetch weather for "${trimmed}"`);
    }
  };

  const handleSelectCity = (city) => {
    setError('');
    if (viewMode === 'compare') {
      setViewMode('single');
    }
    if (city.toLowerCase() === selectedCity.toLowerCase()) {
      setRefreshTick((t) => t + 1);
    } else {
      setSelectedCity(city);
    }
  };

  const handleTogglePin = (city, e) => {
    e.stopPropagation();
    const isAlreadyPinned = pinnedCity && pinnedCity.toLowerCase() === city.toLowerCase();
    setPinnedCity(isAlreadyPinned ? '' : city);
  };

  const handleRemoveCity = (city, e) => {
    e.stopPropagation();
    const remaining = savedCities.filter((c) => c.toLowerCase() !== city.toLowerCase());
    setSavedCities(remaining);

    if (pinnedCity && pinnedCity.toLowerCase() === city.toLowerCase()) {
      setPinnedCity('');
    }

    if (selectedCity.toLowerCase() === city.toLowerCase()) {
      const nextTarget =
        (pinnedCity && remaining.find((c) => c.toLowerCase() === pinnedCity.toLowerCase())) ||
        remaining[0] ||
        '';
      setError('');
      if (nextTarget) {
        setSelectedCity(nextTarget);
      } else {
        setWeatherData(null);
      }
    }
  };

  const handleRestoreDefaults = () => {
    setSavedCities(DEFAULT_CITIES);
    setPinnedCity('');
    setSelectedCity(DEFAULT_CITIES[0]);
    setError('');
    setRefreshTick((t) => t + 1);
  };

  const handleRefresh = () => {
    if (viewMode === 'compare') {
      setCompareRefreshTick((t) => t + 1);
    } else {
      setRefreshTick((t) => t + 1);
    }
  };

  const handleRetrySingle = () => {
    setRefreshTick((t) => t + 1);
  };

  const handleBackToLastValid = () => {
    const fallback =
      savedCities.find((c) => c.toLowerCase() === lastValidCity.toLowerCase()) ||
      savedCities[0] ||
      'San Francisco';
    setError('');
    setSelectedCity(fallback);
  };

  const handleRetryCompareCity = async (city) => {
    setCompareResults((prev) => ({
      ...prev,
      [city]: { status: 'loading', data: null, error: '' },
    }));
    try {
      const response = await fetch(`${API_BASE_URL}/api/weather?city=${encodeURIComponent(city)}`);
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || `Error ${response.status}`);
      }
      const data = await response.json();
      setCompareResults((prev) => ({
        ...prev,
        [city]: { status: 'ok', data, error: '' },
      }));
    } catch (err) {
      setCompareResults((prev) => ({
        ...prev,
        [city]: { status: 'error', data: null, error: err.message || 'Fetch failed' },
      }));
    }
  };

  const toggleMetricCard = (key) => {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopyCoords = async (e) => {
    e.stopPropagation();
    if (!weatherData) return;
    const text = `${weatherData.latitude.toFixed(4)}, ${weatherData.longitude.toFixed(4)}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'absolute';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedCoords(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedCoords(false), 2000);
    } catch {
      setCopiedCoords(false);
    }
  };

  // Derived single-view details
  const activeTheme =
    viewMode === 'single' && weatherData
      ? getThemeFromWeather(weatherData.condition, weatherData.weather_code)
      : 'cloudy';

  const humidityInfo = weatherData ? getHumidityInfo(weatherData.humidity) : null;
  const beaufortInfo = weatherData ? getBeaufortInfo(weatherData.wind_speed) : null;
  const precipInfo = weatherData ? getPrecipitationInfo(weatherData.precipitation) : null;
  const wmoInfo = weatherData ? getWmoInfo(weatherData.weather_code, weatherData.condition) : null;

  // Derived compare-view rows and insights
  const compareItems = useMemo(() => {
    const items = orderedCities.map((city) => ({
      city,
      result: compareResults[city] || { status: compareLoading ? 'loading' : 'idle', data: null, error: '' },
    }));

    const loaded = items.filter((item) => item.result.status === 'ok' && item.result.data);
    if (compareSort === 'saved') return items;

    const errored = items.filter((item) => !(item.result.status === 'ok' && item.result.data));
    const sortedLoaded = [...loaded].sort((a, b) => {
      const da = a.result.data;
      const db = b.result.data;
      if (compareSort === 'temp-desc') return db.temperature - da.temperature;
      if (compareSort === 'temp-asc') return da.temperature - db.temperature;
      if (compareSort === 'wind-desc') return db.wind_speed - da.wind_speed;
      if (compareSort === 'humidity-desc') return db.humidity - da.humidity;
      if (compareSort === 'precip-desc') return db.precipitation - da.precipitation;
      return 0;
    });
    return [...sortedLoaded, ...errored];
  }, [orderedCities, compareResults, compareLoading, compareSort]);

  const compareInsights = useMemo(() => {
    const loaded = compareItems
      .filter((item) => item.result.status === 'ok' && item.result.data)
      .map((item) => item.result.data);

    if (loaded.length < 2) return null;

    let warmest = loaded[0];
    let coolest = loaded[0];
    let windiest = loaded[0];
    let mostHumid = loaded[0];

    for (const d of loaded) {
      if (d.temperature > warmest.temperature) warmest = d;
      if (d.temperature < coolest.temperature) coolest = d;
      if (d.wind_speed > windiest.wind_speed) windiest = d;
      if (d.humidity > mostHumid.humidity) mostHumid = d;
    }

    const metricValues = loaded.map((d) => d[compareMetric]);
    const minVal = Math.min(...metricValues);
    const maxVal = Math.max(...metricValues);

    return { warmest, coolest, windiest, mostHumid, minVal, maxVal };
  }, [compareItems, compareMetric]);

  const activeTimestamp = viewMode === 'compare' ? compareUpdated : lastUpdated;
  const isFetchingNow = viewMode === 'compare' ? compareLoading : loading;
  const activeCityMatch = (city) => {
    if (error) return false;
    const target = weatherData?.city || selectedCity;
    return city.toLowerCase() === target.toLowerCase() || city.toLowerCase() === selectedCity.toLowerCase();
  };

  const compareMetricLabels = {
    temperature: 'Relative Temperature',
    humidity: 'Relative Humidity',
    wind_speed: 'Relative Wind Speed',
    precipitation: 'Relative Precipitation',
  };

  return (
    <div className={`weather-app theme-${activeTheme}`}>
      <AtmosphereBackground theme={activeTheme} />

      <div className="weather-container">
        {/* Top Search, View Mode & Unit Controls */}
        <header className="top-bar">
          <form className="search-form" onSubmit={handleSearch}>
            <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              className="search-input"
              placeholder={viewMode === 'compare' ? 'Add city to comparison...' : 'Search city (e.g. Paris, Tokyo)...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search city"
            />
            <button type="submit" className="search-btn">
              {viewMode === 'compare' ? 'Add' : 'Search'}
            </button>
          </form>

          <div className="top-controls">
            {/* Mode Switcher */}
            <div className="unit-toggle mode-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={`unit-btn ${viewMode === 'single' ? 'active' : ''}`}
                onClick={() => setViewMode('single')}
              >
                Single City
              </button>
              <button
                type="button"
                className={`unit-btn ${viewMode === 'compare' ? 'active' : ''}`}
                onClick={() => setViewMode('compare')}
              >
                Compare ({savedCities.length})
              </button>
            </div>

            {/* Temperature Unit Toggle */}
            <div className="unit-toggle" role="group" aria-label="Temperature unit">
              <button
                type="button"
                className={`unit-btn ${tempUnit === 'C' ? 'active' : ''}`}
                onClick={() => setTempUnit('C')}
                aria-pressed={tempUnit === 'C'}
              >
                °C
              </button>
              <button
                type="button"
                className={`unit-btn ${tempUnit === 'F' ? 'active' : ''}`}
                onClick={() => setTempUnit('F')}
                aria-pressed={tempUnit === 'F'}
              >
                °F
              </button>
            </div>

            {/* Wind Unit Toggle */}
            <div className="unit-toggle" role="group" aria-label="Wind speed unit">
              <button
                type="button"
                className={`unit-btn ${windUnit === 'kmh' ? 'active' : ''}`}
                onClick={() => setWindUnit('kmh')}
                aria-pressed={windUnit === 'kmh'}
              >
                km/h
              </button>
              <button
                type="button"
                className={`unit-btn ${windUnit === 'mph' ? 'active' : ''}`}
                onClick={() => setWindUnit('mph')}
                aria-pressed={windUnit === 'mph'}
              >
                mph
              </button>
            </div>

            {/* Refresh Button + Timestamp */}
            <button
              type="button"
              className="refresh-btn"
              onClick={handleRefresh}
              disabled={isFetchingNow}
              title={activeTimestamp ? `Last updated at ${formatTime(activeTimestamp)}` : 'Refresh weather data'}
              aria-label="Refresh weather data"
            >
              <svg
                className={`refresh-icon ${isFetchingNow ? 'spinning' : ''}`}
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M21 12a9 9 0 1 1-2.64-6.36"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M21 3v6h-6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="refresh-label">
                {activeTimestamp ? formatTime(activeTimestamp) : 'Refresh'}
              </span>
            </button>
          </div>
        </header>

        {/* Saved Locations Pills Bar */}
        <section className="locations-bar-wrap" aria-label="Saved locations management">
          <nav className="locations-bar" aria-label="Saved locations">
            {orderedCities.map((city) => {
              const isPinned = Boolean(pinnedCity && pinnedCity.toLowerCase() === city.toLowerCase());
              const isActive = viewMode === 'single' && activeCityMatch(city);

              return (
                <div
                  key={city}
                  className={`location-pill ${isActive ? 'active' : ''} ${isPinned ? 'pinned' : ''}`}
                >
                  <button
                    type="button"
                    className={`pill-pin-btn ${isPinned ? 'is-pinned' : ''}`}
                    onClick={(e) => handleTogglePin(city, e)}
                    aria-label={isPinned ? `Unpin ${city}` : `Pin ${city} as favorite`}
                    aria-pressed={isPinned}
                    title={isPinned ? 'Pinned favorite (loads first)' : 'Pin as favorite'}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill={isPinned ? 'currentColor' : 'none'} aria-hidden="true">
                      <path
                        d="M12 2.5l2.9 5.88 6.5.94-4.7 4.58 1.11 6.47L12 17.3l-5.81 3.07 1.11-6.47-4.7-4.58 6.5-.94L12 2.5Z"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  <button
                    type="button"
                    className="pill-select-btn"
                    onClick={() => handleSelectCity(city)}
                  >
                    <span>{city}</span>
                  </button>

                  <button
                    type="button"
                    className="pill-remove-btn"
                    onClick={(e) => handleRemoveCity(city, e)}
                    aria-label={`Remove ${city}`}
                    title={`Remove ${city}`}
                  >
                    ×
                  </button>
                </div>
              );
            })}

            {savedCities.length === 0 && (
              <div className="empty-pills-notice">
                <span>No saved cities.</span>
                <button type="button" className="text-action-btn" onClick={handleRestoreDefaults}>
                  Restore defaults
                </button>
              </div>
            )}
          </nav>
        </section>

        {/* SINGLE CITY MODE */}
        {viewMode === 'single' && (
          <>
            {loading && (
              <div className="glass-card status-banner loading-banner" role="status">
                <span className="pulse-dot" />
                <span>
                  Fetching live weather for <strong>{selectedCity}</strong>...
                </span>
              </div>
            )}

            {error && !loading && (
              <div className="glass-card status-banner status-error" role="alert">
                <div className="error-content">
                  <span className="error-title">Unable to load weather for &ldquo;{selectedCity}&rdquo;</span>
                  <p className="error-detail">{error}</p>
                </div>
                <div className="error-actions">
                  <button type="button" className="btn-retry" onClick={handleRetrySingle}>
                    Retry
                  </button>
                  {lastValidCity && lastValidCity.toLowerCase() !== selectedCity.toLowerCase() && (
                    <button type="button" className="btn-secondary" onClick={handleBackToLastValid}>
                      Back to {lastValidCity}
                    </button>
                  )}
                </div>
              </div>
            )}

            {weatherData && !loading && !error && (
              <>
                {/* Hero Card */}
                <section className="glass-card hero-card">
                  <div className="hero-header">
                    <div>
                      <div className="hero-title-row">
                        <h1 className="city-title">{weatherData.city}</h1>
                        {pinnedCity && pinnedCity.toLowerCase() === weatherData.city.toLowerCase() && (
                          <span className="pinned-tag" title="Pinned favorite city">
                            ★ Favorite
                          </span>
                        )}
                      </div>
                      <p className="city-subtitle">
                        {formatCoordCompact(weatherData.latitude, weatherData.longitude)}
                        {lastUpdated ? ` • Updated ${formatTime(lastUpdated)}` : ''}
                      </p>
                    </div>
                    <span className="condition-badge">
                      {weatherData.condition} • WMO {weatherData.weather_code}
                    </span>
                  </div>

                  <div className="hero-body">
                    <div className="temp-display">
                      <WeatherIcon type={activeTheme} size={86} animated />
                      <div className="temp-stack">
                        <span className="temp-value">
                          {formatTemp(weatherData.temperature, tempUnit)}°{tempUnit}
                        </span>
                        <span className="temp-alt">
                          {formatTemp(weatherData.temperature, tempUnit === 'C' ? 'F' : 'C')}°
                          {tempUnit === 'C' ? 'F' : 'C'} equivalent
                        </span>
                      </div>
                    </div>

                    <div className="hero-meta">
                      <div className="hero-meta-chip">
                        <span className="meta-chip-label">Humidity</span>
                        <span className="meta-chip-val">{weatherData.humidity}%</span>
                      </div>
                      <div className="hero-meta-chip">
                        <span className="meta-chip-label">Wind</span>
                        <span className="meta-chip-val">
                          {formatWind(weatherData.wind_speed, windUnit)} {windUnit === 'mph' ? 'mph' : 'km/h'}
                        </span>
                      </div>
                      <div className="hero-meta-chip">
                        <span className="meta-chip-label">Precipitation</span>
                        <span className="meta-chip-val">{weatherData.precipitation} mm</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Interactive Metric Cards */}
                <section aria-label="Interactive weather metrics">
                  <div className="section-header-row">
                    <h2 className="section-title">Live Atmospheric Metrics</h2>
                    <span className="section-hint">Click any card to inspect scales & details</span>
                  </div>

                  <div className="metrics-grid">
                    {/* 1. Humidity Card */}
                    <article
                      className={`metric-card interactive-card ${expandedCards.humidity ? 'expanded' : ''}`}
                    >
                      <button
                        type="button"
                        className="metric-card-trigger"
                        onClick={() => toggleMetricCard('humidity')}
                        aria-expanded={Boolean(expandedCards.humidity)}
                      >
                        <div className="metric-top-row">
                          <span className="metric-label">Humidity</span>
                          <span className={`metric-badge tone-${humidityInfo.tone}`}>{humidityInfo.level}</span>
                        </div>
                        <div className="metric-value-row">
                          <span className="metric-value">{weatherData.humidity}%</span>
                          <span className="expand-chevron" aria-hidden="true">▾</span>
                        </div>
                        <div className="gauge-wrap" aria-hidden="true">
                          <div className="humidity-bar-track">
                            <div className="humidity-zone-dry" />
                            <div className="humidity-zone-comfort" />
                            <div className="humidity-zone-humid" />
                            <span
                              className="gauge-thumb"
                              style={{ left: `${humidityInfo.percent}%` }}
                            />
                          </div>
                          <div className="gauge-ticks">
                            <span>0%</span>
                            <span>30%</span>
                            <span>60%</span>
                            <span>100%</span>
                          </div>
                        </div>
                      </button>

                      {expandedCards.humidity && (
                        <div className="metric-expanded">
                          <p>{humidityInfo.summary}</p>
                        </div>
                      )}
                    </article>

                    {/* 2. Wind Speed Card */}
                    <article
                      className={`metric-card interactive-card ${expandedCards.wind ? 'expanded' : ''}`}
                    >
                      <button
                        type="button"
                        className="metric-card-trigger"
                        onClick={() => toggleMetricCard('wind')}
                        aria-expanded={Boolean(expandedCards.wind)}
                      >
                        <div className="metric-top-row">
                          <span className="metric-label">Wind Speed</span>
                          <span className="metric-badge">Beaufort {beaufortInfo.force}</span>
                        </div>
                        <div className="metric-value-row">
                          <span className="metric-value">
                            {formatWind(weatherData.wind_speed, windUnit)}{' '}
                            <span className="metric-unit">{windUnit === 'mph' ? 'mph' : 'km/h'}</span>
                          </span>
                          <span className="expand-chevron" aria-hidden="true">▾</span>
                        </div>
                        <div className="gauge-wrap" aria-hidden="true">
                          <div className="beaufort-segments">
                            {Array.from({ length: 12 }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`beaufort-seg ${idx < Math.max(1, beaufortInfo.force) && weatherData.wind_speed > 0 ? 'filled' : ''}`}
                              />
                            ))}
                          </div>
                          <div className="gauge-ticks">
                            <span>Calm</span>
                            <span>{beaufortInfo.label}</span>
                            <span>Force 12</span>
                          </div>
                        </div>
                      </button>

                      {expandedCards.wind && (
                        <div className="metric-expanded">
                          <p>
                            <strong>{beaufortInfo.label}:</strong> {beaufortInfo.detail}
                          </p>
                          <p className="metric-conversion-note">
                            Exact: {formatWind(weatherData.wind_speed, 'kmh')} km/h •{' '}
                            {formatWind(weatherData.wind_speed, 'mph')} mph
                          </p>
                        </div>
                      )}
                    </article>

                    {/* 3. Precipitation Card */}
                    <article
                      className={`metric-card interactive-card ${expandedCards.precip ? 'expanded' : ''}`}
                    >
                      <button
                        type="button"
                        className="metric-card-trigger"
                        onClick={() => toggleMetricCard('precip')}
                        aria-expanded={Boolean(expandedCards.precip)}
                      >
                        <div className="metric-top-row">
                          <span className="metric-label">Precipitation</span>
                          <span className="metric-badge">{precipInfo.level}</span>
                        </div>
                        <div className="metric-value-row">
                          <span className="metric-value">
                            {weatherData.precipitation} <span className="metric-unit">mm</span>
                          </span>
                          <span className="expand-chevron" aria-hidden="true">▾</span>
                        </div>
                        <div className="gauge-wrap" aria-hidden="true">
                          <div className="precip-bar-track">
                            <div
                              className="precip-bar-fill"
                              style={{ width: `${precipInfo.fillPercent}%` }}
                            />
                          </div>
                          <div className="gauge-ticks">
                            <span>0 mm</span>
                            <span>2.5</span>
                            <span>7.6+ mm</span>
                          </div>
                        </div>
                      </button>

                      {expandedCards.precip && (
                        <div className="metric-expanded">
                          <p>{precipInfo.summary}</p>
                          <p className="metric-conversion-note">
                            Equivalent depth: {precipInfo.inches} in
                          </p>
                        </div>
                      )}
                    </article>

                    {/* 4. WMO Weather Code Card */}
                    <article
                      className={`metric-card interactive-card ${expandedCards.wmo ? 'expanded' : ''}`}
                    >
                      <button
                        type="button"
                        className="metric-card-trigger"
                        onClick={() => toggleMetricCard('wmo')}
                        aria-expanded={Boolean(expandedCards.wmo)}
                      >
                        <div className="metric-top-row">
                          <span className="metric-label">Weather Code</span>
                          <span className="metric-badge">{wmoInfo.group}</span>
                        </div>
                        <div className="metric-value-row">
                          <span className="metric-value">WMO {weatherData.weather_code}</span>
                          <span className="expand-chevron" aria-hidden="true">▾</span>
                        </div>
                        <div className="wmo-preview-row">
                          <WeatherIcon type={activeTheme} size={24} />
                          <span className="metric-sub">{weatherData.condition}</span>
                        </div>
                      </button>

                      {expandedCards.wmo && (
                        <div className="metric-expanded">
                          <p>
                            <strong>{wmoInfo.title}:</strong> {wmoInfo.detail}
                          </p>
                        </div>
                      )}
                    </article>

                    {/* 5. Coordinates Card */}
                    <article
                      className={`metric-card interactive-card coords-card ${expandedCards.coords ? 'expanded' : ''}`}
                    >
                      <button
                        type="button"
                        className="metric-card-trigger"
                        onClick={() => toggleMetricCard('coords')}
                        aria-expanded={Boolean(expandedCards.coords)}
                      >
                        <div className="metric-top-row">
                          <span className="metric-label">Coordinates</span>
                          <span className="metric-badge">GPS</span>
                        </div>
                        <div className="metric-value-row">
                          <span className="metric-value coord-compact">
                            {weatherData.latitude.toFixed(2)}, {weatherData.longitude.toFixed(2)}
                          </span>
                          <span className="expand-chevron" aria-hidden="true">▾</span>
                        </div>
                        <MiniMapPreview
                          latitude={weatherData.latitude}
                          longitude={weatherData.longitude}
                        />
                      </button>

                      <div className="coord-actions">
                        <button
                          type="button"
                          className="coord-action-btn"
                          onClick={handleCopyCoords}
                        >
                          {copiedCoords ? 'Copied!' : 'Copy Coords'}
                        </button>
                        <a
                          className="coord-action-btn coord-link-btn"
                          href={`https://www.openstreetmap.org/?mlat=${weatherData.latitude}&mlon=${weatherData.longitude}#map=10/${weatherData.latitude}/${weatherData.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open Map ↗
                        </a>
                      </div>

                      {expandedCards.coords && (
                        <div className="metric-expanded">
                          <p>
                            <strong>DMS:</strong> {toDMS(weatherData.latitude, true)} /{' '}
                            {toDMS(weatherData.longitude, false)}
                          </p>
                        </div>
                      )}
                    </article>
                  </div>
                </section>
              </>
            )}
          </>
        )}

        {/* COMPARE CITIES MODE */}
        {viewMode === 'compare' && (
          <section className="compare-section" aria-label="Compare saved cities">
            <div className="glass-card compare-toolbar">
              <div className="compare-toolbar-left">
                <h1 className="compare-title">Compare Saved Cities</h1>
                <p className="compare-subtitle">
                  Live side-by-side conditions across your saved locations
                  {compareUpdated ? ` • Synced ${formatTime(compareUpdated)}` : ''}
                </p>
              </div>

              <div className="compare-controls">
                <label className="compare-select-label">
                  <span>Sort:</span>
                  <select
                    className="compare-select"
                    value={compareSort}
                    onChange={(e) => setCompareSort(e.target.value)}
                  >
                    <option value="saved">Saved order</option>
                    <option value="temp-desc">Warmest first</option>
                    <option value="temp-asc">Coolest first</option>
                    <option value="wind-desc">Windiest first</option>
                    <option value="humidity-desc">Most humid first</option>
                    <option value="precip-desc">Most precipitation</option>
                  </select>
                </label>

                <label className="compare-select-label">
                  <span>Bar Focus:</span>
                  <select
                    className="compare-select"
                    value={compareMetric}
                    onChange={(e) => setCompareMetric(e.target.value)}
                  >
                    <option value="temperature">Temperature</option>
                    <option value="humidity">Humidity</option>
                    <option value="wind_speed">Wind Speed</option>
                    <option value="precipitation">Precipitation</option>
                  </select>
                </label>
              </div>
            </div>

            {compareSearchError && (
              <div className="glass-card status-banner status-error" role="alert">
                <span>{compareSearchError}</span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setCompareSearchError('')}
                >
                  Dismiss
                </button>
              </div>
            )}

            {compareInsights && (
              <div className="insights-strip">
                <div className="insight-pill">
                  <span className="insight-tag">Warmest</span>
                  <strong>{compareInsights.warmest.city}</strong>
                  <span>
                    {formatTemp(compareInsights.warmest.temperature, tempUnit)}°{tempUnit}
                  </span>
                </div>
                <div className="insight-pill">
                  <span className="insight-tag">Coolest</span>
                  <strong>{compareInsights.coolest.city}</strong>
                  <span>
                    {formatTemp(compareInsights.coolest.temperature, tempUnit)}°{tempUnit}
                  </span>
                </div>
                <div className="insight-pill">
                  <span className="insight-tag">Windiest</span>
                  <strong>{compareInsights.windiest.city}</strong>
                  <span>
                    {formatWind(compareInsights.windiest.wind_speed, windUnit)}{' '}
                    {windUnit === 'mph' ? 'mph' : 'km/h'}
                  </span>
                </div>
                <div className="insight-pill">
                  <span className="insight-tag">Most Humid</span>
                  <strong>{compareInsights.mostHumid.city}</strong>
                  <span>{compareInsights.mostHumid.humidity}%</span>
                </div>
              </div>
            )}

            {savedCities.length === 0 ? (
              <div className="glass-card status-banner">
                <p>Add cities using the search bar above or restore the default city list to compare.</p>
                <button type="button" className="btn-retry" onClick={handleRestoreDefaults}>
                  Restore Default Cities
                </button>
              </div>
            ) : (
              <div className="compare-grid">
                {compareItems.map(({ city, result }) => {
                  const isPinned = Boolean(pinnedCity && pinnedCity.toLowerCase() === city.toLowerCase());

                  if (result.status === 'loading' || result.status === 'idle') {
                    return (
                      <article key={city} className="glass-card compare-card compare-loading">
                        <div className="compare-card-head">
                          <h3>{city}</h3>
                          <span className="pulse-dot" />
                        </div>
                        <p className="compare-status-text">Loading live weather...</p>
                      </article>
                    );
                  }

                  if (result.status === 'error' || !result.data) {
                    return (
                      <article key={city} className="glass-card compare-card compare-error">
                        <div className="compare-card-head">
                          <h3>{city}</h3>
                          <button
                            type="button"
                            className="pill-remove-btn"
                            onClick={(e) => handleRemoveCity(city, e)}
                            aria-label={`Remove ${city}`}
                          >
                            ×
                          </button>
                        </div>
                        <p className="compare-error-text">{result.error || 'Could not load city'}</p>
                        <button
                          type="button"
                          className="btn-retry"
                          onClick={() => handleRetryCompareCity(city)}
                        >
                          Retry
                        </button>
                      </article>
                    );
                  }

                  const data = result.data;
                  const cityTheme = getThemeFromWeather(data.condition, data.weather_code);
                  const val = data[compareMetric];
                  let barPercent = 50;
                  if (compareInsights) {
                    const span = compareInsights.maxVal - compareInsights.minVal;
                    barPercent = span === 0 ? 100 : Math.max(10, ((val - compareInsights.minVal) / span) * 100);
                  }

                  return (
                    <article key={city} className={`glass-card compare-card compare-theme-${cityTheme}`}>
                      <div className="compare-card-head">
                        <div>
                          <div className="compare-name-row">
                            <h3>{data.city}</h3>
                            {isPinned && <span className="pinned-star-inline" title="Pinned favorite">★</span>}
                          </div>
                          <span className="compare-condition">{data.condition}</span>
                        </div>
                        <WeatherIcon type={cityTheme} size={42} />
                      </div>

                      <div className="compare-temp-row">
                        <span className="compare-temp">
                          {formatTemp(data.temperature, tempUnit)}°{tempUnit}
                        </span>
                        <span className="compare-wmo">WMO {data.weather_code}</span>
                      </div>

                      <div className="compare-stats">
                        <div>
                          <span>Humidity</span>
                          <strong>{data.humidity}%</strong>
                        </div>
                        <div>
                          <span>Wind</span>
                          <strong>
                            {formatWind(data.wind_speed, windUnit)} {windUnit === 'mph' ? 'mph' : 'km/h'}
                          </strong>
                        </div>
                        <div>
                          <span>Precip</span>
                          <strong>{data.precipitation} mm</strong>
                        </div>
                      </div>

                      <div className="compare-bar-block">
                        <span className="compare-bar-label">
                          {compareMetricLabels[compareMetric] || 'Relative Metric'}
                        </span>
                        <div className="compare-bar-track">
                          <div className="compare-bar-fill" style={{ width: `${barPercent}%` }} />
                        </div>
                      </div>

                      <div className="compare-card-actions">
                        <button
                          type="button"
                          className="compare-inspect-btn"
                          onClick={() => handleSelectCity(data.city || city)}
                        >
                          Inspect Details →
                        </button>
                        <button
                          type="button"
                          className={`compare-icon-btn ${isPinned ? 'is-pinned' : ''}`}
                          onClick={(e) => handleTogglePin(city, e)}
                          aria-label={isPinned ? `Unpin ${city}` : `Pin ${city}`}
                          title={isPinned ? 'Unpin' : 'Pin favorite'}
                        >
                          ★
                        </button>
                        <button
                          type="button"
                          className="compare-icon-btn"
                          onClick={(e) => handleRemoveCity(city, e)}
                          aria-label={`Remove ${city}`}
                          title="Remove"
                        >
                          ×
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
