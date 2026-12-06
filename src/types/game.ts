export type ItemId =
  | 'ore_iron'
  | 'refined_iron'
  | 'energy_core'
  | 'ore_coal'
  | 'ore_copper'
  | 'ore_gold'
  | 'ore_emerald'
  | 'ore_amethyst'
  | 'refined_shard';

export interface ItemDef {
  id: ItemId;
  name: string;
  shortName: string;
  color: string;
  hex: number;
  crushCoins: number;
  crushShards: number;
  weight: number;
  crushable: boolean;
  description: string;
}

export type ShopItemId =
  | 'pickaxe_iron'
  | 'pickaxe_diamond'
  | 'boost_gloves'
  | 'super_headlamp'
  | 'big_backpack'
  | 'medkit_pack'
  | 'surgical_kit'
  | 'cosmetic_golden_hands'
  | 'cosmetic_neon_wrist'
  | 'cosmetic_miner_helmet'
  | 'cosmetic_top_hat';

export interface ShopItemDef {
  id: ShopItemId;
  name: string;
  category: 'upgrade' | 'consumable' | 'cosmetic';
  price: number;
  description: string;
  accentColor: string;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type DeviceMode = 'auto' | 'phone' | 'tablet' | 'laptop' | 'desktop' | 'vr_quest';

export type InteractionTargetType =
  | 'computer'
  | 'crusher'
  | 'shop'
  | 'storage'
  | 'door_button'
  | 'pickup_limb'
  | 'pickup_item'
  | 'heal_monkey'
  | 'revive_pod'
  | 'reactor_valve'
  | 'campfire_seat'
  | null;

export type ActiveModal = 'computer' | 'crusher' | 'shop' | 'storage' | null;

export type InventoryMap = Partial<Record<ItemId, number>>;

export interface GorillaColorOption {
  id: string;
  name: string;
  hex: number;
  css: string;
}

export const GORILLA_COLORS: GorillaColorOption[] = [
  { id: 'charcoal', name: 'Графит', hex: 0x3b2f2c, css: '#3b2f2c' },
  { id: 'crimson', name: 'Алый', hex: 0xdc2626, css: '#dc2626' },
  { id: 'cobalt', name: 'Синий', hex: 0x2563eb, css: '#2563eb' },
  { id: 'lime', name: 'Лайм', hex: 0x65a30d, css: '#65a30d' },
  { id: 'orange', name: 'Оранж', hex: 0xea580c, css: '#ea580c' },
  { id: 'violet', name: 'Фиолет', hex: 0x9333ea, css: '#9333ea' },
  { id: 'cyan', name: 'Циан', hex: 0x0891b2, css: '#0891b2' },
];

export interface HeldBodyPart {
  id: string;
  kind: 'arm' | 'half_upper' | 'half_lower';
  colorHex: number;
  colorCss: string;
  ownerName: string;
}

export interface CheatState {
  fly: boolean;
  longArms: boolean;
  speedBoost: boolean;
  onePunch: boolean;
  godMode: boolean;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  device: string;
  bodyColorHex: number;
  leftArmColorHex: number | null;
  rightArmColorHex: number | null;
  leftArmAttached: boolean;
  rightArmAttached: boolean;
  armLengthScale: number;
  pickaxeTier: 'none' | 'iron' | 'diamond';
  hasFlashlight: boolean;
  flashlightOn: boolean;
  flashlightHand: 'left' | 'right';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  talking: boolean;
  alive: boolean;
  swingPhase: number;
}

export interface SharedDropPayload {
  id: string;
  kind: 'arm' | 'half_upper' | 'half_lower' | 'pickaxe_iron' | 'pickaxe_diamond' | 'flashlight';
  colorHex: number;
  colorCss: string;
  ownerName: string;
  x: number;
  y: number;
  z: number;
}

export interface MultiplayerSnapshot {
  connected: boolean;
  roomCode: string | null;
  selfId: string | null;
  playerCount: number;
  voiceActive: boolean;
  voiceMuted: boolean;
  error: string | null;
  players: RemotePlayerState[];
}

export interface PersistentSave {
  coins: number;
  vault: InventoryMap;
  ownedShopItems: ShopItemId[];
  equippedCosmetics: ShopItemId[];
  bodyColorHex: number;
  leftArmColorHex: number | null;
  rightArmColorHex: number | null;
  totalCrushed: number;
  totalMined: number;
  bestTimeSec: number | null;
  settings: {
    sensitivity: number;
    volume: number;
    muted: boolean;
    quality: GraphicsQuality;
    bigRadar: boolean;
    deviceMode: DeviceMode;
  };
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  battery: number;
  noiseLevel: number;
  score: number;
  totalCores: number;
  zoneName: string;
  threatState: 'SAFE' | 'CLEAR' | 'NEARBY' | 'CHASE' | 'FLEE';
  monsterDistance: number;
  inSafeZone: boolean;
  flashlightOn: boolean;
  hasFlashlight: boolean;
  flashlightInBackpack: boolean;
  flashlightHand: 'left' | 'right';
  interactTarget: InteractionTargetType;
  interactLabel: string | null;
  backpack: InventoryMap;
  backpackCount: number;
  backpackCapacity: number;
  crusherBusy: boolean;
  crusherProgress: number;
  fps: number;
  leftArmAttached: boolean;
  rightArmAttached: boolean;
  leftArmColorCss: string;
  rightArmColorCss: string;
  heldPart: HeldBodyPart | null;
  detectedDevice: Exclude<DeviceMode, 'auto'>;
  nearbyInjuredMonkeyName: string | null;
  screamerActive: boolean;
  reactorValvesDone: number;
  reactorValvesTotal: number;
  reactorCooldownSec: number;
  vrSupported: boolean;
  vrActive: boolean;
  cheats: CheatState;
  multiplayer: MultiplayerSnapshot;
}

export interface EndStats {
  won: boolean;
  deathReason?: string;
  score: number;
  totalCores: number;
  timeSec: number;
  hits: number;
  flees: number;
  dazzles: number;
  minedThisRun: number;
  savedInVaultCount: number;
}

export const ITEM_CATALOG: Record<ItemId, ItemDef> = {
  ore_iron: {
    id: 'ore_iron',
    name: 'Железная руда',
    shortName: 'Железо',
    color: '#cbd5e1',
    hex: 0x94a3b8,
    crushCoins: 45,
    crushShards: 1,
    weight: 1,
    crushable: true,
    description: 'Единственная руда шахты. Дробилка перерабатывает её в 45 монет и железный слиток.',
  },
  refined_iron: {
    id: 'refined_iron',
    name: 'Железный слиток',
    shortName: 'Слиток',
    color: '#e2e8f0',
    hex: 0xe2e8f0,
    crushCoins: 0,
    crushShards: 0,
    weight: 1,
    crushable: false,
    description: 'Очищенное железо из дробилки. Хранится в Сейфе.',
  },
  energy_core: {
    id: 'energy_core',
    name: 'Энерго-ядро базы',
    shortName: 'Ядро',
    color: '#38bdf8',
    hex: 0x38bdf8,
    crushCoins: 120,
    crushShards: 2,
    weight: 1,
    crushable: true,
    description: 'Найденное энерго-ядро. Можно хранить в сейфе или раздробить.',
  },
  ore_coal: {
    id: 'ore_coal',
    name: 'Угольная порода',
    shortName: 'Уголь',
    color: '#64748b',
    hex: 0x64748b,
    crushCoins: 15,
    crushShards: 0,
    weight: 1,
    crushable: true,
    description: 'Старый запас породы из сейфа.',
  },
  ore_copper: {
    id: 'ore_copper',
    name: 'Медная руда',
    shortName: 'Медь',
    color: '#fb923c',
    hex: 0xf97316,
    crushCoins: 30,
    crushShards: 0,
    weight: 1,
    crushable: true,
    description: 'Старый запас меди из сейфа.',
  },
  ore_gold: {
    id: 'ore_gold',
    name: 'Золотой самородок',
    shortName: 'Золото',
    color: '#fbbf24',
    hex: 0xfacc15,
    crushCoins: 65,
    crushShards: 1,
    weight: 1,
    crushable: true,
    description: 'Старый запас золота из сейфа.',
  },
  ore_emerald: {
    id: 'ore_emerald',
    name: 'Шахтный изумруд',
    shortName: 'Изумруд',
    color: '#34d399',
    hex: 0x10b981,
    crushCoins: 110,
    crushShards: 1,
    weight: 1,
    crushable: true,
    description: 'Редкий кристалл.',
  },
  ore_amethyst: {
    id: 'ore_amethyst',
    name: 'Аметист глубин',
    shortName: 'Аметист',
    color: '#c084fc',
    hex: 0xa855f7,
    crushCoins: 160,
    crushShards: 2,
    weight: 1,
    crushable: true,
    description: 'Эпический кристалл.',
  },
  refined_shard: {
    id: 'refined_shard',
    name: 'Очищенный осколок',
    shortName: 'Осколок',
    color: '#22d3ee',
    hex: 0x06b6d4,
    crushCoins: 0,
    crushShards: 0,
    weight: 1,
    crushable: false,
    description: 'Продукт дробилки. Хранится в сейфе.',
  },
};

export const SHOP_CATALOG: ShopItemDef[] = [
  {
    id: 'pickaxe_iron',
    name: 'Усиленная железная кирка',
    category: 'upgrade',
    price: 80,
    description: 'Ускоряет добычу железа в шахте и выбивает +1 дополнительный кусок.',
    accentColor: '#94a3b8',
  },
  {
    id: 'pickaxe_diamond',
    name: 'Алмазная кирка',
    category: 'upgrade',
    price: 250,
    description: 'Мгновенная добыча железной жилы и +2 куска железа за удар.',
    accentColor: '#38bdf8',
  },
  {
    id: 'boost_gloves',
    name: 'Перчатки Гориллы',
    category: 'upgrade',
    price: 150,
    description: '+35% силы толчка от стен и пола (Gorilla Tag VR) и +20% скорости.',
    accentColor: '#f59e0b',
  },
  {
    id: 'super_headlamp',
    name: 'Прожектор-каска',
    category: 'upgrade',
    price: 180,
    description: 'Дальний луч фонаря на 60% мощнее — быстрее отпугивает жутких монстров.',
    accentColor: '#fde047',
  },
  {
    id: 'big_backpack',
    name: 'Грузовой рюкзак',
    category: 'upgrade',
    price: 140,
    description: 'Расширяет вместимость рюкзака с 12 до 28 предметов.',
    accentColor: '#34d399',
  },
  {
    id: 'surgical_kit',
    name: 'Хирургический набор',
    category: 'consumable',
    price: 55,
    description: 'Восстанавливает здоровье, заряжает фонарик и пришивает утраченную руку.',
    accentColor: '#22d3ee',
  },
  {
    id: 'medkit_pack',
    name: 'Экстренная аптечка',
    category: 'consumable',
    price: 40,
    description: 'Мгновенно восстанавливает здоровье до 100% и заряжает батарею.',
    accentColor: '#fb7185',
  },
  {
    id: 'cosmetic_golden_hands',
    name: 'Золотые лапы',
    category: 'cosmetic',
    price: 220,
    description: 'Блестящие золотые перчатки на ваших 3D-руках гориллы.',
    accentColor: '#fbbf24',
  },
  {
    id: 'cosmetic_neon_wrist',
    name: 'Неоновые браслеты',
    category: 'cosmetic',
    price: 110,
    description: 'Светящиеся циановые браслеты на запястьях гориллы.',
    accentColor: '#22d3ee',
  },
  {
    id: 'cosmetic_miner_helmet',
    name: 'Каска шахтёра',
    category: 'cosmetic',
    price: 130,
    description: 'Жёлтая шахтёрская каска с подсветкой.',
    accentColor: '#facc15',
  },
  {
    id: 'cosmetic_top_hat',
    name: 'Цилиндр джентльмена',
    category: 'cosmetic',
    price: 300,
    description: 'Легендарный чёрный цилиндр в стиле Gorilla Tag.',
    accentColor: '#a855f7',
  },
];
