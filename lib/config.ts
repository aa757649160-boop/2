// 主API和备用API的基础URL
export const MAIN_API_BASE_URL = 'https://ai.comfly.org';
export const BACKUP_API_BASE_URL = 'https://grsaapi.com';
// 收款码图片路径
export const PAYMENT_QRCODE = '/qrcode/payment_qrcode.png';
// 充值档位配置
export const RECHARGE_OPTIONS = [
{ amount: 12, points: 10, label: '12元 = 10积分' },
{ amount: 118, points: 100, label: '118元 = 100积分' },
{ amount: 230, points: 200, label: '230元 = 200积分' },
{ amount: 1100, points: 1000, label: '1100元 = 1000积分' },
];
// 模型价格配置
// 对话模型：每千token价格，单位：积分
// 图片/视频模型：单次调用价格，单位：积分
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
// OpenAI 对话模型
'gpt-5.5': { input: 0.008, output: 0.05 },
'gpt-5.4-2026-03-05': { input: 0.005, output: 0.032 },
'gpt-5.4': { input: 0.005, output: 0.03 },
// Claude 对话模型
'claude-opus-4-7': { input: 0.009, output: 0.052 },
'claude-sonnet-4-6-thinking': { input: 0.006, output: 0.03 },
'claude-sonnet-4-6': { input: 0.005, output: 0.03 },
// 图片生成模型
'gpt-image-2-1k': { input: 0.07, output: 0 },
'gpt-image-2-2k': { input: 0.08, output: 0 },
'gpt-image-2-4k': { input: 0.12, output: 0 },
// gpt-image-2.5-sunburst 定价
'gpt-image-2.5-sunburst-1k': { input: 0.17, output: 0 },
'gpt-image-2.5-sunburst-2k': { input: 0.2, output: 0 },
'gpt-image-2.5-sunburst-4k': { input: 0.25, output: 0 },
// gpt-image-2.6-sunburst 定价
'gpt-image-2.6-sunburst-1k': { input: 0.12, output: 0 },
'gpt-image-2.6-sunburst-2k': { input: 0.14, output: 0 },
'gpt-image-2.6-sunburst-4k': { input: 0.2, output: 0 },
// gpt-image-2 稳定接口定价：提示0.03/K tokens，补全0.15/K tokens
'gpt-image-2-stable-1k': { input: 0.36, output: 0 },
'gpt-image-2-stable-2k': { input: 0.4, output: 0 },
'gpt-image-2-stable-4k': { input: 0.5, output: 0 },
// gpt-image-2.5-sunburst 稳定接口定价（与 gpt-image-2 稳定接口同线路）
'gpt-image-2.5-sunburst-stable-1k': { input: 0.4, output: 0 },
'gpt-image-2.5-sunburst-stable-2k': { input: 0.45, output: 0 },
'gpt-image-2.5-sunburst-stable-4k': { input: 0.54, output: 0 },
// gpt-image-2.6-sunburst 稳定接口定价（稳定线路）
'gpt-image-2.6-sunburst-stable-1k': { input: 0.4, output: 0 },
'gpt-image-2.6-sunburst-stable-2k': { input: 0.45, output: 0 },
'gpt-image-2.6-sunburst-stable-4k': { input: 0.5, output: 0 },
'nano-banana-2-1k': { input: 0.24, output: 0 },
'nano-banana-2-2k': { input: 0.3, output: 0 },
'nano-banana-2-4k': { input: 0.35, output: 0 },
// nano-banana-2 稳定接口定价：价格与普通接口一致
'nano-banana-2-stable-1k': { input: 0.3, output: 0 },
'nano-banana-2-stable-2k': { input: 0.35, output: 0 },
'nano-banana-2-stable-4k': { input: 0.4, output: 0 },
// gemini-nano-banana-2.1 稳定接口定价
'gemini-nano-banana-2.1-stable-1k': { input: 0.24, output: 0 },
'gemini-nano-banana-2.1-stable-2k': { input: 0.26, output: 0 },
'gemini-nano-banana-2.1-stable-4k': { input: 0.32, output: 0 },
// gemini-nano-banana-3 稳定接口定价（新增 8K 档）
'gemini-nano-banana-3-stable-1k': { input: 0.2, output: 0 },
'gemini-nano-banana-3-stable-2k': { input: 0.24, output: 0 },
'gemini-nano-banana-3-stable-4k': { input: 0.35, output: 0 },
'gemini-nano-banana-3-stable-8k': { input: 0.68, output: 0 },
// 视频生成模型
'veo3.1': { input: 1.8, output: 0 }, // Google veo3.1模型
'doubao-seedance-2-0-260128': { input: 7.5, output: 0 }, // 1.5积分/秒 * 默认5秒
};
// 对话模型分组
export const CHAT_MODELS: Record<string, string[]> = {
'OpenAI': ['gpt-5.5', 'gpt-5.4-2026-03-05', 'gpt-5.4'],
'Claude': ['claude-opus-4-7', 'claude-sonnet-4-6-thinking', 'claude-sonnet-4-6'],
};
// 图片模型分组
export const IMAGE_MODELS: Record<string, {
models: string[];
note?: string;
}> = {
'gpt-image-2': {
models: ['1k', '2k', '4k'],
},
'gpt-image-2.5-sunburst': {
models: ['1k', '2k', '4k'],
},
'gpt-image-2.6-sunburst': {
models: ['1k', '2k', '4k'],
},
'gpt-image-2-stable': {
models: ['1k', '2k', '4k'],
note: '稳定接口：提示稳定分组消耗巨大可用正常分组出图后用稳定分组放大,每多一张参考图积分多0.01',
},
'gpt-image-2.5-sunburst-stable': {
models: ['1k', '2k', '4k'],
note: '稳定接口：提示稳定分组消耗巨大可用正常分组出图后用稳定分组放大,每多一张参考图积分多0.01',
},
'gpt-image-2.6-sunburst-stable': {
models: ['1k', '2k', '4k'],
note: '稳定接口：提示稳定分组消耗巨大可用正常分组出图后用稳定分组放大,每多一张参考图积分多0.01',
},
'nano-banana-2': {
models: ['1k', '2k', '4k'],
note: 'nano-banana2',
},
'nano-banana-2-stable': {
models: ['1k', '2k', '4k'],
note: '稳定接口：使用稳定优质接口全力维护',
},
'gemini-nano-banana-2.1-stable': {
models: ['1k', '2k', '4k'],
note: '稳定接口：使用稳定优质接口全力维护',
},
'gemini-nano-banana-3-stable': {
models: ['1k', '2k', '4k', '8k'],
note: '稳定接口：使用稳定优质接口全力维护，支持 1K/2K/4K/8K 四档输出',
},
};
// 视频模型
export const VIDEO_MODELS: string[] = ['veo3.1', 'doubao-seedance-2-0-260128'];
// 默认模型
export const DEFAULT_CHAT_MODEL = 'gpt-5.5';
export const DEFAULT_IMAGE_MODEL = 'gpt-image-2';
export const DEFAULT_VIDEO_MODEL = 'veo3.1';
// 兼容旧代码的导出
export const ADMIN_USER_ID = process.env.ADMIN_USER_ID || 'admin';
export const MAIN_API = {
baseUrl: MAIN_API_BASE_URL,
apiKey: process.env.MAIN_API_KEY || '',
};
export const BACKUP_API = {
baseUrl: BACKUP_API_BASE_URL,
apiKey: process.env.BACKUP_API_KEY || '',
};
// 稳定接口API配置
export const STABLE_API = {
baseUrl: MAIN_API_BASE_URL,
apiKey: process.env.STABLE_API_KEY || '',
};
// 兼容旧页面的导出别名
export const RECHARGE_TIERS = RECHARGE_OPTIONS;

/**
 * 按充值金额查服务端档位对应的积分（服务端唯一可信来源）
 * 不在档位表中返回 null，调用方应拒绝该请求
 */
export function pointsForAmount(amount: number): number | null {
  const tier = RECHARGE_OPTIONS.find((o) => Number(o.amount) === Number(amount));
  return tier ? tier.points : null;
}
export const IMAGE_RESOLUTIONS: Record<string, string[]> = {
  '1k': [
    '1024x1024', // 1:1
    '1792x1008', // 16:9
    '1008x1792', // 9:16
    '1360x1024', // 4:3
    '1024x1360', // 3:4
    '1536x1024', // 3:2
    '1024x1536', // 2:3
    '1280x1024', // 5:4
    '1024x1280', // 4:5
    '2384x1024', // 21:9
    '1024x2384', // 9:21
  ],
  '2k': [
    '2048x2048', // 1:1
    '3584x2016', // 16:9
    '2016x3584', // 9:16
    '2720x2048', // 4:3
    '2048x2720', // 3:4
    '3072x2048', // 3:2
    '2048x3072', // 2:3
    '2560x2048', // 5:4
    '2048x2560', // 4:5
    '4768x2048', // 21:9
    '2048x4768', // 9:21
  ],
  '4k': [
    '4096x4096', // 1:1
    '7168x4032', // 16:9
    '4032x7168', // 9:16
    '5440x4096', // 4:3
    '4096x5440', // 3:4
    '6144x4096', // 3:2
    '4096x6144', // 2:3
    '5120x4096', // 5:4
    '4096x5120', // 4:5
    '9536x4096', // 21:9
    '4096x9536', // 9:21
  ],
  '8k': [
    '7680x7680', // 1:1
    '7680x4320', // 16:9
    '4320x7680', // 9:16
    '7680x5760', // 4:3
    '5760x7680', // 3:4
    '7680x5120', // 3:2
    '5120x7680', // 2:3
    '7680x6144', // 5:4
    '6144x7680', // 4:5
    '7680x3296', // 21:9
    '3296x7680', // 9:21
  ],
};

/**
 * 绘图比例（顺序必须与 IMAGE_RESOLUTIONS 每档数组一一对应）
 * 前端下拉、后端组装请求统一走这里，避免各处各写一套比例表导致 16:9/9:16 掉回 1:1
 */
export const ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '21:9', '9:21'];

/** 分辨率档位（模型名末尾后缀即档位） */
export const RESOLUTION_TIERS = ['1k', '2k', '4k', '8k'];

/** 找出与给定宽高比最接近的标准比例（用对数距离，横竖比例对称比较） */
export function nearestAspect(ratio: number): string {
  if (!isFinite(ratio) || ratio <= 0) return '1:1';
  let best = '1:1';
  let min = Infinity;
  for (const r of ASPECT_RATIOS) {
    const [w, h] = r.split(':').map(Number);
    const diff = Math.abs(Math.log(ratio) - Math.log(w / h));
    if (diff < min) { min = diff; best = r; }
  }
  return best;
}

/** 把各种写法（16:9、16x9、16/9、auto、空）归一化成标准比例，无法识别时返回 null */
export function normalizeAspect(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const raw = input.trim().toLowerCase();
  if (!raw || raw === 'auto' || raw === '默认' || raw === '默认自动') return null;
  const direct = ASPECT_RATIOS.find(r => r === raw);
  if (direct) return direct;
  const m = raw.match(/^(\d+(?:\.\d+)?)\s*[:\/x×*]\s*(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  return nearestAspect(parseFloat(m[1]) / parseFloat(m[2]));
}

/** 像素尺寸 → 标准比例（1024x1792 → 9:16） */
export function aspectFromSize(size?: string | null): string | null {
  if (!size || typeof size !== 'string') return null;
  const m = size.trim().match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!m) return null;
  const w = parseInt(m[1], 10);
  const h = parseInt(m[2], 10);
  if (!w || !h) return null;
  return nearestAspect(w / h);
}

/** 按档位 + 比例取该档位的标准像素尺寸 */
export function sizeForAspect(tier: string, ratio: string): string {
  const list = IMAGE_RESOLUTIONS[tier] || IMAGE_RESOLUTIONS['1k'];
  const i = ASPECT_RATIOS.indexOf(ratio);
  return (i > -1 && list[i]) ? list[i] : (list[0] || '1024x1024');
}

/** 按档位 + 比例取像素尺寸，并限制最长边（缩小时保持比例，宽高对齐 16 的倍数） */
export function fitSizeForAspect(tier: string, ratio: string, maxSide: number): string {
  const base = sizeForAspect(tier, ratio);
  const [w, h] = base.split('x').map(Number);
  if (!w || !h) return base;
  const long = Math.max(w, h);
  if (!maxSide || long <= maxSide) return `${w}x${h}`;
  const align16 = (v: number) => Math.max(16, Math.round(v / 16) * 16);
  const [rw, rh] = ratio.split(':').map(Number);
  if (rw >= rh) return `${align16(maxSide)}x${align16((maxSide * rh) / rw)}`;
  return `${align16((maxSide * rw) / rh)}x${align16(maxSide)}`;
}

/** 宽高对齐 16 的倍数，并限制最长边（仅用于参考图原始尺寸这类任意尺寸） */
export function alignPixelSize(size: string, maxSide = 3840): string {
  const m = String(size || '').trim().match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!m) return '1024x1024';
  let width = parseInt(m[1], 10);
  let height = parseInt(m[2], 10);
  if (!width || !height) return '1024x1024';
  const align16 = (v: number) => Math.max(16, Math.ceil(v / 16) * 16);
  width = align16(width);
  height = align16(height);
  const long = Math.max(width, height);
  if (maxSide && long > maxSide) {
    const scale = maxSide / long;
    width = align16(Math.floor(width * scale));
    height = align16(Math.floor(height * scale));
  }
  return `${width}x${height}`;
}
// 绘图预设提示词，管理员可以在这里修改、增加、删除预设
export const IMAGE_PRESETS = [
  {
    name: '一键证件照',
    prompt: '把这张照片做成标准证件照，白色背景，正装，高清，专业，光线均匀，证件照标准',
  },
  {
    name: '一键去路人',
    prompt: '移除这张照片里的路人，只保留主体人物，修复背景，让图片自然流畅，高清无痕迹',
  },
  {
    name: '一键人物精修',
    prompt: '对这张上传的人物照片进行专业人像精修：1. 身份保留：完全保留人物原生五官样貌、面部特征与脸型，100%保留人物原本的辨识度，不修改原本的长相；2. 皮肤优化：去除面部瑕疵、痘痘、油光与暗沉，均匀肤色，做自然轻微磨皮，完整保留毛孔、皮肤纹理等原生细节，无过度磨皮的塑料假脸感，无网红美颜感；3. 细节增强：增强眼神光提亮眼部神采，轻微锐化睫毛、眉毛与发丝细节，自然提亮牙齿，柔和淡化眼袋与泪沟阴影，不改变五官原本的形态；4. 光影调整：优化面部光影层次，增强立体感，光线柔和自然，消除生硬的面部阴影；5. 色彩校正：调整整体色调为自然通透风格，还原真实健康的肤色，无色彩偏色，提升画面整体清晰度与质感；6. 全局约束：保持照片原本的构图、背景与人物姿势完全不变，仅优化人物主体的精修效果。需要避免：过度磨皮、假脸感、网红滤镜、五官变形、肤色过度增白、修改背景或人物姿势。最终效果符合专业商业人像精修标准，输出8K高清细节。',
  },
  {
    name: '一键产品精修',
    prompt: '对这张上传的产品照片进行专业商业精修：1. 核心约束：**100%保留产品本身的所有原生细节与特征**，包括产品的造型、尺寸、品牌logo、标识、原生材质纹理、设计细节，完全不改变产品本身的任何属性，完整保留产品原本的辨识度与真实样貌，禁止修改产品的任何设计元素；2. 精修调整：- 瑕疵去除：仅清除产品表面的临时瑕疵，包括灰尘、指纹、轻微划痕、污渍，全程不损伤产品本身的设计纹理与细节；- 光影优化：优化产品的光影层次，增强光影立体感，让光线柔和均匀，突出产品的轮廓与材质质感，消除生硬的过曝反光或死黑阴影；- 色彩校正：精准校正产品色彩，还原产品真实的原厂原色，让色彩通透饱满、纯净无偏色，匹配商业展示的色彩标准；- 细节增强：轻微锐化产品的细节，让logo、纹理、边角等细节更清晰锐利，提升画面整体清晰度；3. 全局约束：保持照片原本的构图、背景、产品的位置与摆放姿势完全不变，仅对产品主体进行精修优化，不改动任何其他区域。需要避免：改变产品的造型/尺寸/颜色/设计细节，过度修图导致产品失真，模糊产品的logo与标识，修改背景或构图，额外添加任何不属于原图的元素。最终效果符合电商商业主图精修标准，输出8K高清细节，质感高级真实。',
  },
  {
    name: '一键毛坯变效果图',
    prompt: '基于这张上传的毛坯房实拍照片，生成对应的精装修室内设计效果图：1. 核心约束：**100%保留原始空间的所有结构特征**，包括房间的户型格局、墙体位置、门窗的位置与大小、天花板高度、空间透视关系、相机拍摄角度，完全不改变原始房间的尺寸、结构与空间比例，确保改造后还是同一个真实空间；2. 改造内容：- 硬装改造：将毛坯的水泥墙面、水泥地面、裸露的管线、粗糙基层，全部替换为现代简约风格的精装修硬装：墙面换成浅灰色哑光乳胶漆，地面换成浅灰色多层实木地板，顶面做简约双眼皮吊顶+嵌入防眩筒灯，安装平整的顶角线与踢脚线，完成所有基础装修收尾；- 软装搭配：搭配同风格的适配客厅的软装家具：简约布艺沙发、岩板茶几、悬浮电视柜、奶白色窗帘、简约落地灯，点缀少量装饰画与桌面绿植，让空间完整饱满，符合现代家居的舒适感；- 光影优化：优化空间的自然采光与室内灯光效果，光线柔和明亮，营造温馨通透的家居氛围，所有阴影完全符合原始空间的透视逻辑，不违和；3. 效果要求：最终为照片级真实感的室内效果图，质感细腻真实，色彩自然柔和，8K高清细节，和真实装修完工后的效果完全一致。需要避免：改变原始空间的户型、墙体、门窗位置，扭曲空间透视，修改房间尺寸，添加不存在的隔断/结构，过度夸张的装修风格，失真的塑料假质感。',
  },
  {
    name: '一键试衣图二放服装',
    prompt: '参考图1是目标人物照片，参考图2是目标服装照片，请完成自然的虚拟试衣效果：1. 核心双保留约束：- 人物侧：100%完全保留参考图1中人物的所有原生特征，包括人物的五官、长相、发型、身材、姿势、动作、背景、原本的光影环境，不改变人物的任何属性，完整保留人物的辨识度，禁止修改人物的任何内容；- 服装侧：100%完全保留参考图2中服装的所有设计细节，包括服装的款式、颜色、图案、材质、纹理、品牌logo、纽扣、拉链、装饰等所有细节，不修改服装的任何设计，禁止改变服装的颜色、图案或细节；2. 融合适配要求：- 将参考图2的服装，自然贴合地穿在参考图1的人物身上，完美适配人物的身材与姿势，根据人物的动作生成自然合理的衣物褶皱，完全贴合人体曲线，没有违和感；- 同步调整服装的光影效果，让服装的光照、阴影、明暗完全匹配参考图1中人物原本的光影环境，确保服装和人物的光线风格完全统一，就像这件衣服原本就处在这个场景里；3. 最终效果：整体自然真实，没有任何拼接、P图的痕迹，就像人物原本就穿着这件衣服拍摄的原生照片一样，高清8K细节，质感真实自然。需要避免：改变人物的长相/身材/姿势，改变服装的颜色/图案/细节，服装和人物光影不匹配，出现拼接痕迹，衣服褶皱不合理，扭曲人物或服装的特征，模糊细节。',
  },
  {
    name: '一键漫展场照精修',
    prompt: '参考图1是我需要修改的目标图片，参考图2是你刚收到的这张cos风格参考图，请同步完成两个任务：1. 对目标图里的人物进行专业人像精修；2. 将处理后的目标图修改为参考图2的专属风格，全程保留目标图的所有核心内容不变：1. 核心约束：100%保留目标图片的人物原生五官、长相、姿势、构图、结构完全不变，不改变人物的辨识度，只做精修和风格调整，绝对不改动目标图的主体内容；2. 人物精修要求：- 皮肤处理：去除人物面部的瑕疵、油光、暗沉，均匀肤色，做自然轻微磨皮，完整保留毛孔、皮肤纹理等原生细节，无过度磨皮的塑料假脸感，无网红美颜感；- 细节增强：增强人物的眼神光提亮眼部神采，轻微锐化睫毛、眉毛、发丝细节，自然提亮牙齿，柔和淡化眼袋阴影，不改变五官原本的形态；- 光影优化：优化人物的面部光影层次，增强立体感，光线柔和自然，和整体环境光影匹配；3. 风格匹配要求（精修完成后同步应用）：- 调色逻辑：和参考图完全一致——精修后的人物主体保留完整的饱和色彩，所有背景区域做去色处理，转为黑白色灰度效果，用色彩对比突出主体；- 景深效果：和参考图完全一致——给目标图的背景做自然的焦外虚化（Bokeh），模糊背景的杂乱细节，精修后的人物主体保持清晰锐利；- 影调质感：和参考图完全一致——匹配参考图的冷调暗调电影感影调，还原参考图的室内点光源光影效果，高光柔和、阴影有层次，整体通透质感和参考图完全对齐；4. 最终效果：人物精修自然真实，整体风格、调色、光影、景深和参考图2完全统一，就像用参考图的拍摄风格重新拍摄了精修后的目标图的内容，自然真实，8K高清细节。需要避免：改变目标图的主体/人物的长相/姿势/构图，过度磨皮假脸，给主体也做去色，虚化主体，背景没有做虚化，风格不匹配参考图。',
  },
  {
    name: '一键电商详情页',
    prompt: '基于我上传的这张产品参考图，严格保留参考图中产品的完整外形、颜色、材质、所有细节特征，禁止修改、重绘产品本身，仅将该产品作为核心主体，生成一张完整的中文电商产品详情页竖版长图。整张图按照国内电商详情页的标准结构，从上到下依次排版以下模块：1. 顶部主图区：参考图的产品放在区域中央，上方是加粗的产品大标题，下方是简短的产品slogan，自动识别产品类型生成适配的文案；2. 核心卖点区：3-4个圆角信息卡片，每个卡片配简约小图标，自动提炼该产品的3-4个核心卖点，文案简洁醒目；3. 产品细节区：2-3个细节展示模块，自动根据产品类型展示对应的产品细节（如面料纹理、功能接口、成分特点等），配对应的说明文案；4. 规格参数区：清晰的表格形式，列出该产品的基础规格参数，自动适配产品类型生成合理的参数内容；5. 售后保障区：4个小图标+文案，展示电商通用的售后保障内容（如正品保障、七天无理由、现货速发等，自动适配产品类型调整）；6. 底部引导区：醒目的下单引导文案，包含发货时效、基础优惠信息。整体风格为现代简约的专业电商设计风格，符合淘宝、京东、拼多多等国内主流电商平台的审美，配色与参考图的产品色调协调统一，低饱和、不突兀；所有文字均为清晰规范的简体中文，无乱码、错字、模糊，排版整齐层次分明，信息密度适中不拥挤；画面比例为纵向长图，比例3:10，适配移动端和PC端的电商详情页浏览；画质为4K高清，写实商业设计质感，光影柔和自然，与产品原始光影协调，无卡通、插画、过度美化的效果。自动识别参考图中的产品类型，自动生成所有适配的文案内容，无需我额外提供产品信息；禁止修改参考图中的产品本身，仅做排版整合，确保产品在详情页中展示清晰、突出。',
  },
];
