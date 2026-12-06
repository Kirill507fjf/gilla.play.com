import { DeviceMode, GORILLA_COLORS, PersistentSave } from '../types/game';

const STORAGE_KEY = 'monkey_vr_gorilla_mine_save_v2';

export function getDefaultSave(): PersistentSave {
  return {
    coins: 60,
    vault: {
      ore_iron: 2,
    },
    ownedShopItems: [],
    equippedCosmetics: [],
    bodyColorHex: GORILLA_COLORS[0].hex,
    leftArmColorHex: null,
    rightArmColorHex: null,
    totalCrushed: 0,
    totalMined: 0,
    bestTimeSec: null,
    settings: {
      sensitivity: 3.5,
      volume: 0.65,
      muted: false,
      quality: 'high',
      bigRadar: true,
      deviceMode: 'auto',
    },
  };
}

export function loadPersistentSave(): PersistentSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('monkey_vr_gorilla_mine_save_v1');
    if (!raw) return getDefaultSave();
    const parsed = JSON.parse(raw) as Partial<PersistentSave>;
    const def = getDefaultSave();
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : def.coins,
      vault: parsed.vault && typeof parsed.vault === 'object' ? { ...parsed.vault } : { ...def.vault },
      ownedShopItems: Array.isArray(parsed.ownedShopItems) ? parsed.ownedShopItems : [],
      equippedCosmetics: Array.isArray(parsed.equippedCosmetics) ? parsed.equippedCosmetics : [],
      bodyColorHex: typeof parsed.bodyColorHex === 'number' ? parsed.bodyColorHex : def.bodyColorHex,
      leftArmColorHex: typeof parsed.leftArmColorHex === 'number' ? parsed.leftArmColorHex : null,
      rightArmColorHex: typeof parsed.rightArmColorHex === 'number' ? parsed.rightArmColorHex : null,
      totalCrushed: typeof parsed.totalCrushed === 'number' ? parsed.totalCrushed : 0,
      totalMined: typeof parsed.totalMined === 'number' ? parsed.totalMined : 0,
      bestTimeSec: typeof parsed.bestTimeSec === 'number' ? parsed.bestTimeSec : null,
      settings: {
        ...def.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return getDefaultSave();
  }
}

export function savePersistentData(save: PersistentSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function resetPersistentData(): PersistentSave {
  const fresh = getDefaultSave();
  savePersistentData(fresh);
  return fresh;
}

export function detectDeviceProfile(override: DeviceMode = 'auto'): Exclude<DeviceMode, 'auto'> {
  if (override !== 'auto') return override;
  const ua = navigator.userAgent || '';
  if (/OculusBrowser|Quest 2|Quest 3|Quest 3S|Meta Quest|VR/i.test(ua)) {
    return 'vr_quest';
  }
  const hasTouch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  const maxDim = Math.max(window.innerWidth, window.innerHeight);
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (hasTouch && minDim >= 600 && maxDim >= 800)) {
    return 'tablet';
  }
  if (/Android|iPhone|iPod|Mobile/i.test(ua) || (hasTouch && minDim < 600)) {
    return 'phone';
  }
  if (window.innerWidth <= 1440 && /Mac|Win|Linux/i.test(ua)) {
    return 'laptop';
  }
  return 'desktop';
}
