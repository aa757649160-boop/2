import {
  ASPECT_RATIOS,
  CHAT_MODELS,
  IMAGE_MODELS,
  MODEL_PRICING,
} from '@/lib/config';

/**
 * 云卷studio 模型目录：直接复用网站 lib/config.ts 的模型与积分价格表，
 * 新增/调整网站模型时桌面端模型列表会自动同步，无需改桌面端。
 *
 * 模型按系列展示（同系列 1K/2K/4K/8K 合并为一个模型，分辨率由桌面端“尺寸”下拉选择），
 * 比例列表含「自动」（auto）：自动按参考图比例出图。
 */

export type StudioImageModel = {
  id: string;
  name: string;
  displayName: string;
  type: 'image';
  family: string;
  tier: string; // 默认档位：1k / 2k / 4k / 8k
  stable: boolean;
  upstreamModel: string;
  apiFormat: 'openai';
  /** 小卷助手/PS 插件按协议筛选内置修图模型：gemini（香蕉系列）或 openai_image（GPT Image 系列） */
  protocol: 'openai_image' | 'gemini';
  sizes: string[];
  resolutions: string[];
  pricing: { mode: 'BY_RESOLUTION'; prices: Record<string, number> };
  capabilities: {
    ratios: string[];
    sizes: string[];
    referenceImages: boolean;
    maxReferenceImages: number;
    /** 是否支持「普通图片 / 分层 PSD」输出（仅香蕉 3 支持一次返回多张图层图） */
    rasterLayers?: boolean;
  };
  description: string;
  badge?: string;
};

export type StudioInferenceModel = {
  id: string;
  name: string;
  displayName: string;
  type: 'text';
  text: true;
  multimodal: boolean;
  maxInputTokens: number;
  maxOutputTokens: number;
  inputPointsPerMillion: number;
  outputPointsPerMillion: number;
  description: string;
};

const FAMILY_DISPLAY: Record<string, string> = {
  'gpt-image-2': 'GPT Image 2',
  'gpt-image-2.5-sunburst': 'GPT Image 2.5 Sunburst',
  'gpt-image-2.6-sunburst': 'GPT Image 2.6 Sunburst',
  'nano-banana-2': 'Nano Banana 2',
  'gemini-nano-banana-2.1': 'Gemini Nano Banana 2.1',
  'gemini-nano-banana-3': 'Gemini Nano Banana 3',
};

const CHAT_DISPLAY: Record<string, string> = {
  'gpt-5.5': 'GPT-5.5',
  'gpt-5.4-2026-03-05': 'GPT-5.4 (2026-03-05)',
  'gpt-5.4': 'GPT-5.4',
  'claude-opus-4-7': 'Claude Opus 4.7',
  'claude-sonnet-4-6-thinking': 'Claude Sonnet 4.6 Thinking',
  'claude-sonnet-4-6': 'Claude Sonnet 4.6',
};

/** 桌面端比例下拉：第一个是「自动」，其余为网站支持的标准比例 */
export const IMAGE_RATIO_OPTIONS = ['auto', ...ASPECT_RATIOS];

function familyBase(family: string) {
  return family.replace(/-stable$/i, '');
}

function prettyFamily(family: string) {
  const base = familyBase(family);
  return FAMILY_DISPLAY[base] || base.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function roundPrice(n: number) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

/**
 * 发给上游中转站的基础模型名（与网页端 app/api/image/route.ts 的规则保持一致）：
 * - 去掉 -stable 标记（档位通过 image_size 传给上游）
 * - nano-banana-* 系列统一映射到 gemini-3.1-flash-image-preview
 */
export function resolveUpstreamImageModel(model: Pick<StudioImageModel, 'family' | 'stable'>): string {
  let apiModel = model.stable ? model.family.replace('-stable', '') : model.family;
  if (apiModel.startsWith('nano-banana')) {
    apiModel = 'gemini-3.1-flash-image-preview';
  }
  return apiModel;
}

let imageCache: StudioImageModel[] | null = null;

export function getImageModels(): StudioImageModel[] {
  if (imageCache) return imageCache;
  const list: StudioImageModel[] = [];

  for (const [family, info] of Object.entries(IMAGE_MODELS)) {
    const stable = /-stable$/i.test(family);
    const displayBase = prettyFamily(family);
    const prices: Record<string, number> = {};
    const tiers: string[] = [];

    for (const tier of info.models || []) {
      // 价格表仍以「系列-档位」为 key（如 gpt-image-2.6-sunburst-stable-4k）
      const pricingRow = MODEL_PRICING[`${family}-${tier}`];
      if (!pricingRow || !(Number(pricingRow.input) > 0)) continue;
      const tierUpper = String(tier).toUpperCase();
      if (prices[tierUpper] !== undefined) continue;
      tiers.push(tierUpper);
      prices[tierUpper] = roundPrice(Number(pricingRow.input));
    }
    if (tiers.length === 0) continue;

    const upstreamModel = resolveUpstreamImageModel({ family, stable });
    const priceText = tiers.map((t) => `${t} ${prices[t]}`).join(' / ');
    const defaultTier = String(tiers[0]).toLowerCase();

    list.push({
      // 不再按档位拆成多个模型：一个系列就是一个模型，分辨率在桌面端单独选择
      id: family,
      name: family,
      displayName: `${displayBase}${stable ? ' · 稳定' : ''}`,
      type: 'image',
      family,
      tier: defaultTier,
      stable,
      upstreamModel,
      apiFormat: 'openai',
      protocol: /nano-banana|gemini/i.test(family) ? 'gemini' : 'openai_image',
      sizes: tiers,
      resolutions: tiers,
      pricing: { mode: 'BY_RESOLUTION', prices },
      capabilities: {
        ratios: IMAGE_RATIO_OPTIONS,
        sizes: tiers,
        referenceImages: true,
        maxReferenceImages: 8,
        rasterLayers: /^(?:gemini-)?nano-banana-3$/i.test(familyBase(family)),
      },
      description: `${displayBase}${stable ? ' · 稳定线路' : ''} · 支持 ${tiers.join('/')} · 积分：${priceText}${info.note ? ' · ' + info.note : ''}`,
      badge: stable ? '稳定' : undefined,
    });
  }

  imageCache = list;
  return imageCache;
}

/**
 * 解析模型 ID：
 * - 新格式：系列名（gpt-image-2 / gpt-image-2-stable / gemini-nano-banana-3-stable …）
 * - 兼容旧格式：系列名-档位（gpt-image-2-stable-4k），同时返回其中携带的档位
 */
export function resolveImageModelRequest(rawId: string): { model: StudioImageModel; legacyTier: string | null } | null {
  const key = String(rawId || '').trim();
  if (!key) return null;
  const models = getImageModels();

  const direct = models.find((m) => m.id === key || m.name === key);
  if (direct) return { model: direct, legacyTier: null };

  const lower = key.toLowerCase();
  const legacy = lower.match(/^(.*?)-(1k|2k|4k|8k)$/);
  if (legacy) {
    const model = models.find((m) => m.id === legacy[1]);
    if (model && model.pricing.prices[legacy[2].toUpperCase()] > 0) {
      return { model, legacyTier: legacy[2].toUpperCase() };
    }
  }
  return null;
}

export function getImageModel(id: string): StudioImageModel | null {
  return resolveImageModelRequest(id)?.model || null;
}

/** 规整档位：只接受当前模型已定价的档位，否则返回 null */
export function normalizeTier(model: StudioImageModel, rawTier: unknown): string | null {
  const tier = String(rawTier ?? '').trim().toUpperCase();
  if (!tier) return null;
  if (model.pricing.prices[tier] > 0) return tier;
  return null;
}

/** 解析客户端选择的尺寸档位，只允许当前模型定价档位；不合法时回落到默认档位 */
export function resolveSelectedTier(model: StudioImageModel, rawTier: unknown): string {
  return normalizeTier(model, rawTier) || Object.keys(model.pricing.prices)[0] || String(model.tier || '1K').toUpperCase();
}

export function getTierPrice(model: StudioImageModel, tier?: string | null): number {
  const key = normalizeTier(model, tier) || Object.keys(model.pricing.prices)[0];
  return Number(model.pricing.prices[key]) || 0;
}

/**
 * 图片任务积分价格：与网页端 app/api/image/route.ts 完全同一套算法
 * - 普通接口：模型该档位单价 × 张数 + 参考图数 × 0.01
 * - 稳定接口：（模型该档位单价 + 参考图数 × 0.02）× 张数
 */
export function computeImageCost(model: StudioImageModel, referenceCount = 0, n = 1, tier?: string | null): number {
  const basePrice = getTierPrice(model, tier);
  const refs = Math.max(0, Math.floor(Number(referenceCount) || 0));
  const count = Math.max(1, Math.floor(Number(n) || 1));
  if (model.stable) {
    return roundPrice((basePrice + refs * 0.02) * count);
  }
  return roundPrice(basePrice * count + refs * 0.01);
}

let inferenceCache: StudioInferenceModel[] | null = null;

export function getInferenceModels(): StudioInferenceModel[] {
  if (inferenceCache) return inferenceCache;
  const ids: string[] = [];
  for (const group of Object.values(CHAT_MODELS)) {
    for (const id of group) {
      if (!ids.includes(id)) ids.push(id);
    }
  }
  // CHAT_MODELS 没列到但 MODEL_PRICING 里有 output 单价的对话模型也自动上架
  for (const [id, price] of Object.entries(MODEL_PRICING)) {
    if (price.output > 0 && !ids.includes(id)) ids.push(id);
  }

  const list: StudioInferenceModel[] = [];
  for (const id of ids) {
    const price = MODEL_PRICING[id];
    if (!price || !(price.input >= 0) || !(price.output > 0)) continue;
    list.push({
      id,
      name: id,
      displayName: CHAT_DISPLAY[id] || id,
      type: 'text',
      text: true,
      multimodal: /(gpt-5|claude|gemini)/i.test(id),
      maxInputTokens: /claude/i.test(id) ? 200000 : 128000,
      maxOutputTokens: /claude/i.test(id) ? 8192 : 16384,
      inputPointsPerMillion: roundPrice(price.input * 1000),
      outputPointsPerMillion: roundPrice(price.output * 1000),
      description: `每百万 Token：输入 ${roundPrice(price.input * 1000)} 积分 / 输出 ${roundPrice(price.output * 1000)} 积分`,
    });
  }
  inferenceCache = list;
  return inferenceCache;
}

export function getInferenceModel(id: string): StudioInferenceModel | null {
  const key = String(id || '').trim();
  if (!key) return null;
  return getInferenceModels().find((m) => m.id === key) || null;
}