import {
  ASPECT_RATIOS,
  CHAT_MODELS,
  IMAGE_MODELS,
  MODEL_PRICING,
} from '@/lib/config';

/**
 * 云卷studio 模型目录：直接复用网站 lib/config.ts 的模型与积分价格表，
 * 新增/调整网站模型时桌面端模型列表会自动同步，无需改桌面端。
 */

export type StudioImageModel = {
  id: string;
  name: string;
  displayName: string;
  type: 'image';
  family: string;
  tier: string; // 1k / 2k / 4k / 8k
  stable: boolean;
  upstreamModel: string;
  apiFormat: 'openai';
  sizes: string[];
  resolutions: string[];
  pricing: { mode: 'BY_RESOLUTION'; prices: Record<string, number> };
  capabilities: {
    ratios: string[];
    sizes: string[];
    referenceImages: boolean;
    maxReferenceImages: number;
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
 * - 去掉 -stable- 标记
 * - 去掉末尾的 1k/2k/4k/8k 档位（档位通过 image_size 传给上游）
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
    const baseFamily = familyBase(family);
    for (const tier of info.models || []) {
      const id = `${family}-${tier}`;
      const pricingRow = MODEL_PRICING[id];
      if (!pricingRow || !(Number(pricingRow.input) > 0)) continue;
      const tierUpper = String(tier).toUpperCase();
      const price = roundPrice(Number(pricingRow.input));
      const displayBase = prettyFamily(family);
      const displayName = `${displayBase} ${tierUpper}${stable ? ' · 稳定' : ''}`;
      const upstreamModel = resolveUpstreamImageModel({ family, stable });

      list.push({
        id,
        name: id,
        displayName,
        type: 'image',
        family,
        tier: String(tier).toLowerCase(),
        stable,
        upstreamModel,
        apiFormat: 'openai',
        sizes: [tierUpper],
        resolutions: [tierUpper],
        pricing: { mode: 'BY_RESOLUTION', prices: { [tierUpper]: price } },
        capabilities: {
          ratios: ASPECT_RATIOS,
          sizes: [tierUpper],
          referenceImages: true,
          maxReferenceImages: 8,
        },
        description: `${displayBase} · ${tierUpper} 档${stable ? ' · 稳定线路' : ''}${info.note ? ' · ' + info.note : ''}`,
        badge: stable ? '稳定' : undefined,
      });
    }
  }

  imageCache = list;
  return imageCache;
}

export function getImageModel(id: string): StudioImageModel | null {
  const key = String(id || '').trim();
  if (!key) return null;
  return getImageModels().find((m) => m.id === key) || null;
}

/**
 * 图片任务积分价格：与网页端 app/api/image/route.ts 完全同一套算法
 * - 普通接口：模型单价 × 张数 + 参考图数 × 0.01
 * - 稳定接口：（模型单价 + 参考图数 × 0.02）× 张数
 */
export function computeImageCost(model: StudioImageModel, referenceCount = 0, n = 1): number {
  const basePrice = Number(MODEL_PRICING[model.id]?.input) || 0;
  const refs = Math.max(0, Math.floor(Number(referenceCount) || 0));
  const count = Math.max(1, Math.floor(Number(n) || 1));
  if (model.stable) {
    return roundPrice((basePrice + refs * 0.02) * count);
  }
  return roundPrice(basePrice * count + refs * 0.01);
}

/** 解析客户端选择的尺寸档位，只允许当前模型定价档位 */
export function resolveSelectedTier(model: StudioImageModel, rawTier: unknown): string {
  const tier = String(rawTier || '').trim().toUpperCase();
  if (tier && model.pricing.prices[tier] > 0) return tier;
  return Object.keys(model.pricing.prices)[0] || String(model.tier || '1K').toUpperCase();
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