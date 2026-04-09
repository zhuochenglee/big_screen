import * as THREE from 'three';
import { GLTFLoader } from './libs/three.js/examples/jsm/loaders/GLTFLoader.js';

const MAX_ALARMS_DISPLAY = 4;
const alarmSeenAt = new Map();

// 加载配置文件
const MODEL_PATH = 'assets/models/tongcheng.glb';
const TAGS_JSON_PATH = './data/tags.json';
const MARKER_MAP_JSON_PATH = './data/markerMap.json';

// 绑定页面元素
const metricElements = document.querySelectorAll('[data-metric]');
const alertList = document.getElementById('alertList');
const alarmTotal = document.getElementById('alarmTotal');
const modelCanvas = document.getElementById('modelCanvas');
const modelStage = document.getElementById('modelStage');
const modelStatus = document.querySelector('.model-status');

// 页面里可能不存在，做兼容处理
const modelCaption = document.querySelector('.model-caption');
const proViewBtn = document.getElementById('proViewBtn');

const alarmStatHigh = document.querySelector('.alarm-stat.danger .stat-value');
const alarmStatWarn = document.querySelector('.alarm-stat.warn .stat-value');
const alarmStatInfo = document.querySelector('.alarm-stat.info .stat-value');

// 渲染器，场景，相机，glb 根节点，容器组
let renderer;
let scene;
let camera;
let loadedModel;
let modelGroup;

const markerObjects = new Map(); // markerName -> Object3D
const markerStates = new Map(); // markerName -> { active: boolean, level: 'high'|'medium'|'low' }

// 数据字典
let tags = []; // from tags.json (array)
let markerMap = {}; // from markerMap.json (object: TagName -> MarkerName)

// 看板元素与 TagName 绑定，如果没有数据则使用内置模拟数据
const dashboardMetricToTag = {
  'Flow.Instant': '101',
  'RegMeter.InletPressure': '102',
  'Reg.OutletPressure': '103',
  'BOG.InletPressure': '104',
  'Tank1.Pressure': '105',
  'Tank1.Level': '106',
  'Tank2.Pressure': '107',
  'Tank2.Level': '108',
  'BOG.OutletTemp': '109',
  'Unload.OutletPressure': '110',
  'InstAir.SouthPressure': '111',
  'NorthAir.NorthPressure': '112',
  'AmbientVaporizer.InletPressure': '113',
  'AmbientVaporizer.OutletTemp1': '114',
  'AmbientVaporizer.OutletTemp2': '115',
  'Reg1.InletTemp': '116',
  'Reg2.InletTemp': '117',
  'RegMeter.BOGInletPressure': '118',
  'Odorant.Level': '119',
  'Flow.Total': '120',
};

// =========================
// Formatting & mock helpers
// =========================
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const formatNumber = (value, decimals) => {
  if (!Number.isFinite(value)) return '--';
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

// 内置模拟数据
const demoMetrics = {
  flow: { value: 3680, min: 3200, max: 4200, step: 24, decimals: 0 },
  pressure: { value: 4.2, min: 3.6, max: 4.8, step: 0.04, decimals: 1 },
  outPressure: { value: 1.6, min: 1.2, max: 1.9, step: 0.03, decimals: 1 },
  temp: { value: 22.5, min: 18, max: 28, step: 0.2, decimals: 1 },
  odor: { value: 15.2, min: 13, max: 18, step: 0.2, decimals: 1 },
  valve: { value: 62, min: 40, max: 82, step: 1.2, decimals: 0 },
  tankLevel: { value: 68, min: 42, max: 88, step: 0.8, decimals: 0 },
  tankPressure: { value: 120, min: 80, max: 160, step: 1.2, decimals: 0 },
  lngTemp: { value: -162.5, min: -168, max: -155, step: 0.2, decimals: 1 },
  vapTemp: { value: 8.4, min: 3, max: 14, step: 0.2, decimals: 1 },
  bogFlow: { value: 180, min: 120, max: 240, step: 2.8, decimals: 0 },
  pumpHz: { value: 48, min: 36, max: 60, step: 0.6, decimals: 1 },
};

const driftValue = (config) => {
  const direction = Math.random() > 0.5 ? 1 : -1;
  const noise = Math.random() * config.step;
  const next = config.value + direction * noise;
  config.value = clamp(next, config.min, config.max);
  return config.value;
};

// Build a drift state per TagName so your offline demo looks stable.
const tagState = new Map(); // tag -> { value,min,max,step,decimals }

const guessRangeByTag = (tag, unit) => {
  const t = (tag || '').toLowerCase();
  const u = (unit || '').toLowerCase();

  if (t.endsWith('.alarmstate')) return { min: 0, max: 1, step: 1, decimals: 0, value: 0 };

  if (t.includes('level')) return { min: 0, max: 100, step: 1.2, decimals: 0, value: 65 };
  if (t.includes('flow.instant')) return { min: 3000, max: 4500, step: 30, decimals: 0, value: 3600 };
  if (t.includes('flow.total')) return { min: 0, max: 999999, step: 200, decimals: 0, value: 120000 };

  if (t.includes('pressure')) {
    if (u.includes('kpa')) return { min: 80, max: 160, step: 1.5, decimals: 0, value: 120 };
    return { min: 0.8, max: 5.5, step: 0.05, decimals: 2, value: 2.2 };
  }

  if (t.includes('temp')) return { min: -30, max: 80, step: 0.4, decimals: 1, value: 22 };

  return { min: 0, max: 100, step: 0.5, decimals: 1, value: 10 };
};

const initTagState = () => {
  tagState.clear();
  for (const t of tags) {
    const tag = t?.tag;
    if (!tag) continue;
    const unit = t?.unit || '';
    const cfg = guessRangeByTag(tag, unit);
    tagState.set(tag, { ...cfg });
  }
};

const mockSnapshotFromTags = () => {
  const snapshot = {};
  for (const [tag, cfg] of tagState.entries()) {
    if (tag.toLowerCase().endsWith('.alarmstate')) {
      snapshot[tag] = 0 //Math.random() > 0.9 ? 1 : 0;
      continue;
    }

    if (tag.toLowerCase().includes('flow.total')) {
      cfg.value = cfg.value + Math.random() * cfg.step;
      snapshot[tag] = cfg.value;
      continue;
    }

    snapshot[tag] = driftValue(cfg);
  }
  return snapshot;
};

// =========================
// UI updates
// =========================
const updateClock = () => {
  const now = new Date();
  const time = now.toLocaleTimeString('zh-CN', { hour12: false });
  const date = now.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });

  const timeEl = document.getElementById('clock');
  const dateEl = document.getElementById('date');

  if (timeEl) timeEl.textContent = time;
  if (dateEl) dateEl.textContent = date;
};

const updateMetrics = (snapshot) => {
  const currentDemo = Object.keys(demoMetrics).reduce((acc, key) => {
    acc[key] = driftValue(demoMetrics[key]);
    return acc;
  }, {});

  metricElements.forEach((el) => {
    const metricKey = el.dataset.metric;
    let value = currentDemo[metricKey];
    let decimals = demoMetrics[metricKey]?.decimals ?? 1;

    const tag = dashboardMetricToTag[metricKey];
    if (tag && snapshot && snapshot[tag] != null) {
      value = Number(snapshot[tag]);
      const state = tagState.get(tag);
      if (state) decimals = state.decimals;
    }

    el.textContent = formatNumber(value, decimals);
  });
};

const alarmLevelFallback = (alarmTag) => {
  const t = (alarmTag || '').toLowerCase();
  if (t.includes('reg.') || t.includes('bog.')) return 'high';
  if (t.includes('tank')) return 'medium';
  return 'low';
};

const buildAlarmListFromSnapshot = (snapshot) => {
  const now = Date.now();
  const all = [];

  for (const t of tags) {
    if (!t?.tag) continue;
    if ((t.type || '').toUpperCase() !== 'DI') continue;
    if (!t.tag.toLowerCase().endsWith('.alarmstate')) continue;

    if (Number(snapshot?.[t.tag]) === 1) {
      if (!alarmSeenAt.has(t.tag)) alarmSeenAt.set(t.tag, now);

      all.push({
        level: alarmLevelFallback(t.tag),
        tag: t.tag,
        text: t.description || t.tag,
        timeMs: alarmSeenAt.get(t.tag),
      });
    }
  }

  const activeTags = new Set(all.map((a) => a.tag));
  for (const k of alarmSeenAt.keys()) {
    if (!activeTags.has(k)) alarmSeenAt.delete(k);
  }

  all.sort((a, b) => (b.timeMs || 0) - (a.timeMs || 0));

  const display = all.slice(0, MAX_ALARMS_DISPLAY);
  return { all, display };
};

const renderAlarms = ({ all, display }) => {
  if (!alertList) return;

  alertList.innerHTML = '';

  if (!display.length) {
    const li = document.createElement('li');
    li.className = 'alarm-item empty';
    li.textContent = '当前无报警';
    alertList.appendChild(li);
  } else {
    for (const a of display) {
      const li = document.createElement('li');
      li.className = `alarm-item ${a.level}`;
      li.textContent = a.text;
      alertList.appendChild(li);
    }
  }

  const counts = { high: 0, medium: 0, low: 0 };
  for (const a of all) {
    counts[a.level] = (counts[a.level] || 0) + 1;
  }

  if (alarmTotal) alarmTotal.textContent = String(all.length);
  if (alarmStatHigh) alarmStatHigh.textContent = String(counts.high);
  if (alarmStatWarn) alarmStatWarn.textContent = String(counts.medium);
  if (alarmStatInfo) alarmStatInfo.textContent = String(counts.low);
};

// =========================
// Marker blinking (3D)
// =========================
const setObjectOpacity = (obj, opacity) => {
  obj.traverse((child) => {
    if (!child.isMesh) return;

    if (child.material && !child.material.userData?._clonedForMarker) {
      child.material = child.material.clone();
      child.material.userData = {
        ...(child.material.userData || {}),
        _clonedForMarker: true,
      };
    }

    if (child.material) {
      child.material.transparent = true;
      child.material.opacity = opacity;
      child.material.depthWrite = false;
    }
  });
};

const registerMarkers = () => {
  if (!loadedModel || !markerMap) return;

  const uniqueNames = Array.from(new Set(Object.values(markerMap).filter(Boolean)));

  for (const name of uniqueNames) {
    const obj = loadedModel.getObjectByName(name);
    if (!obj) continue;

    markerObjects.set(name, obj);
    markerStates.set(name, { active: false, level: 'low' });
    setObjectOpacity(obj, 0.05);
  }
};

const getMarkerNameForAlarmTag = (alarmTag) => {
  if (!alarmTag) return null;
  if (markerMap[alarmTag]) return markerMap[alarmTag];

  if (alarmTag.endsWith('.AlarmState')) {
    const base = alarmTag.replace(/\.AlarmState$/, '');
    if (markerMap[base]) return markerMap[base];
  }

  return null;
};

const applyMarkerStatesFromAlarms = (alarms = []) => {
  for (const [name, st] of markerStates.entries()) {
    markerStates.set(name, { ...st, active: false });
  }

  for (const a of alarms) {
    const markerName = getMarkerNameForAlarmTag(a.tag);
    if (!markerName) continue;

    markerStates.set(markerName, {
      active: true,
      level: a.level,
    });
  }
};

const updateMarkerBlink = (nowMs) => {
  const t = nowMs / 1000;

  for (const [name, st] of markerStates.entries()) {
    const obj = markerObjects.get(name);
    if (!obj) continue;

    if (!st.active) {
      setObjectOpacity(obj, 0.05);
      continue;
    }

    const speed = st.level === 'high' ? 5 : st.level === 'medium' ? 3.5 : 2.5;
    const alpha = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(t * speed));
    setObjectOpacity(obj, alpha);
  }
};

// =========================
// Three.js
// =========================
const fitCameraToModel = (object, fillFactor = 1) => {
  if (!camera) return;

  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  object.position.sub(center);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const fov = camera.fov * (Math.PI / 180);
  const fitHeightDistance = maxDim / (2 * Math.tan(fov / 2));
  const fitWidthDistance = fitHeightDistance / (camera.aspect || 1);
  let distance = Math.max(fitHeightDistance, fitWidthDistance);
  distance = distance / Math.max(fillFactor, 0.1);

  const yaw = -Math.PI / 12;
  const pitch = -Math.PI / 4;
  const x = Math.cos(pitch) * Math.sin(yaw) * distance;
  const y = Math.sin(pitch) * distance;
  const z = Math.cos(pitch) * Math.cos(yaw) * distance;

  camera.position.set(x, y, z);
  camera.near = distance / 100;
  camera.far = distance * 100;
  camera.updateProjectionMatrix();
  camera.lookAt(0, 0, 0);
};

const resizeRenderer = () => {
  if (!renderer || !camera || !modelStage) return;

  const width = modelStage.clientWidth || 1;
  const height = modelStage.clientHeight || 1;

  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
};

const renderLoop = () => {
  requestAnimationFrame(renderLoop);

  if (modelGroup) {
    modelGroup.rotation.z += 0.0005;
  }

  updateMarkerBlink(performance.now());

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
};

const initThree = () => {
  if (!modelStage || !modelCanvas) return;

  renderer = new THREE.WebGLRenderer({
    canvas: modelCanvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio || 1);

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(6, 3.5, 6);
  scene.add(camera);

  const ambient = new THREE.AmbientLight(0xbfd7ff, 0.6);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const hemi = new THREE.HemisphereLight(0x8fb4ff, 0x0a0f1f, 0.6);
  scene.add(hemi);

  const rimLight = new THREE.PointLight(0x58a6ff, 0.7, 40);
  rimLight.position.set(-6, 6, -4);
  scene.add(rimLight);

  modelGroup = new THREE.Group();
  scene.add(modelGroup);

  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(6, 6, 0.2, 64, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x0c1426,
      transparent: true,
      opacity: 0.6,
      wireframe: true,
    })
  );
  ground.rotation.x = Math.PI / 2;
  ground.position.y = -0.1;
  scene.add(ground);

  const loader = new GLTFLoader();
  loader.load(
    MODEL_PATH,
    (gltf) => {
      loadedModel = gltf.scene;

      loadedModel.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      modelGroup.add(loadedModel);

      resizeRenderer();
      fitCameraToModel(loadedModel, 1.3);
      modelGroup.rotation.y = -0.2;
      modelGroup.position.set(-1, 10, 0);

      registerMarkers();

      if (modelStatus) {
        modelStatus.style.display = 'none';
      }
    },
    undefined,
    (err) => {
      console.error('GLB 加载失败:', err);

      if (modelStatus) {
        modelStatus.style.display = 'block';
        modelStatus.textContent = '模型加载失败';
      }

      if (modelCaption) {
        modelCaption.textContent = '模型加载失败';
      }
    }
  );

  resizeRenderer();

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5;

  renderLoop();
};

// =========================
// Load config
// =========================
const loadConfig = async () => {
  try {
    const [tagsJson, markerMapJson] = await Promise.all([
      fetch(TAGS_JSON_PATH, { cache: 'no-store' }).then((r) => r.json()),
      fetch(MARKER_MAP_JSON_PATH, { cache: 'no-store' }).then((r) => r.json()),
    ]);

    tags = Array.isArray(tagsJson) ? tagsJson : [];
    markerMap = markerMapJson && typeof markerMapJson === 'object' ? markerMapJson : {};
    initTagState();
  } catch (e) {
    console.warn('加载 tags.json / markerMap.json 失败，将使用纯离线演示数据。', e);
    tags = [];
    markerMap = {};
  }
};

// =========================
// Main loop
// =========================
const tick = () => {
  const snapshot = tags.length ? mockSnapshotFromTags() : null;

  updateMetrics(snapshot);

  const alarms = tags.length
    ? buildAlarmListFromSnapshot(snapshot || {})
    : {
        all: [
          {
            level: 'low',
            tag: '',
            text: '运行平稳（离线模拟）',
            timeMs: Date.now(),
          },
        ],
        display: [
          {
            level: 'low',
            tag: '',
            text: '运行平稳（离线模拟）',
            timeMs: Date.now(),
          },
        ],
      };

  renderAlarms(alarms);
  applyMarkerStatesFromAlarms(alarms.display);
};

// =========================
// 趋势图功能
// =========================
const historyData = new Map();
const trendModal = document.getElementById('trendModal');
const trendChart = document.getElementById('trendChart');
const trendTitle = document.getElementById('trendTitle');

const closeTrendModal = () => {
  trendModal?.classList.remove('active');
};

window.closeTrendModal = closeTrendModal;

trendModal?.addEventListener('click', (e) => {
  if (e.target === trendModal) {
    closeTrendModal();
  }
});

document.addEventListener('click', (e) => {
  const card = e.target.closest('.metric-card');
  if (!card || !trendModal || !trendChart || !trendTitle) return;

  const valueEl = card.querySelector('[data-metric]');
  const labelEl = card.querySelector('.metric-label');
  const unitEl = card.querySelector('.metric-unit');

  if (!valueEl || !labelEl || !unitEl) return;

  const label = labelEl.textContent;
  const unit = unitEl.textContent;
  const metric = valueEl.dataset.metric;

  if (!metric) return;

  trendTitle.textContent = `${label} - 历史趋势`;
  trendModal.classList.add('active');

  if (!historyData.has(metric)) {
    historyData.set(metric, []);
  }

  const data = historyData.get(metric) || [];
  const ctx = trendChart.getContext('2d');
  if (!ctx) return;

  const w = (trendChart.width = trendChart.offsetWidth || 800);
  const h = (trendChart.height = trendChart.offsetHeight || 400);

  ctx.clearRect(0, 0, w, h);

  if (data.length < 2) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '14px Inter';
    ctx.textAlign = 'center';
    ctx.fillText('数据收集中...', w / 2, h / 2);
    return;
  }

  const padding = 40;
  const chartW = w - padding * 2;
  const chartH = h - padding * 2;
  const values = data.map((d) => d.value).filter(Number.isFinite);

  if (values.length < 2) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '14px Inter';
    ctx.textAlign = 'center';
    ctx.fillText('数据收集中...', w / 2, h / 2);
    return;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 2;
  ctx.beginPath();

  data.forEach((d, i) => {
    if (!Number.isFinite(d.value)) return;

    const x = padding + (i / Math.max(data.length - 1, 1)) * chartW;
    const y = padding + chartH - ((d.value - min) / range) * chartH;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.stroke();

  ctx.fillStyle = '#1f2937';
  ctx.font = '12px Inter';
  ctx.textAlign = 'left';
  ctx.fillText(`${max.toFixed(1)} ${unit}`, 5, padding);
  ctx.fillText(`${min.toFixed(1)} ${unit}`, 5, h - padding);
});

setInterval(() => {
  metricElements.forEach((el) => {
    const metric = el.dataset.metric;
    const value = Number((el.textContent || '').replace(/,/g, ''));

    if (!metric || !Number.isFinite(value)) return;

    if (!historyData.has(metric)) {
      historyData.set(metric, []);
    }

    const history = historyData.get(metric);
    history.push({ time: Date.now(), value });

    if (history.length > 50) history.shift();
  });
}, 2000);

// =========================
// Boot
// =========================
updateClock();
initThree();

loadConfig().finally(() => {
  registerMarkers();

  tick();
  setInterval(updateClock, 1000);
  setInterval(tick, 1500);
});

window.addEventListener('resize', () => {
  resizeRenderer();
});

if (proViewBtn) {
  proViewBtn.addEventListener('click', () => {
    window.open('http://localhost:10008', '_blank', 'noopener');
  });
}