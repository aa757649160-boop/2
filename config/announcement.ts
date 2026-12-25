// 全局左侧公告栏配置
// 你可以直接修改这里的内容来更新公告，无需修改页面代码
export const globalAnnouncement = {
  // 公告栏标题
  title: "📢 网站公告",
  // 公告列表，每条公告占一行
  contentList: [
    "⚠️ 本网站的AI仅供测试和体验。请有意识地遵守当地法律法规，不要将其用于非法用途。本网站不承担任何法律责任",
    "⚠️ 生成历史在页面下方只保存当天生成内容，请及时下载",
    "✅ 付款后上传付款截图，充值申请提交后请等待管理员审核，审核成功后积分到账",
    "👋 最新支持gpt-image-2.5,gpt-image-2生图拆分psd目前只能本地部署",
    "💳 视频支持谷歌veo-3.1和seedance2.0",
    "⏳ 最新桌面版PS插件下载地址：
    https://pan.baidu.com/s/1XJkWDyKBsqEoCsXOC15P3w?pwd=t28y 提取码: t28y 所有模型保证未掺水",
    "⚡ 如需学习comfyui工作流出图和本地模型使用方法或有功能提议请联系管理员",
    "📞 如有问题联系管理员（微信：aa757649160）"
  ],
  // 公告栏样式配置（可按需调整）
  style: {
    width: "280px",        // 公告栏宽度
    bgColor: "#fefce8",    // 背景色（浅黄色，和系统主色匹配）
    borderColor: "#fde68a",// 边框色
    textColor: "#78350f",  // 文字色
    titleColor: "#f59e0b"  // 标题色（系统主色）
  },
  // 是否显示公告栏（true=显示，false=隐藏）
  isShow: true
};
