import type { Settings, SiteContent, Layout } from "./models";

/** 字段缺失或未能取回时的统一占位文案（后续接入英文双语时对应 "unknown"）。 */
export const MISSING_TEXT_FALLBACK = "获取失败";

export const defaultSettings: Settings = {
  activeTheme: "ore-emerald",
  activeVariant: "light",
  source: "fixture",
  scenario: "java",
  pollSeconds: 15,
  staleSeconds: 60,
  allowClientTiming: false,
};

export const defaultContent: SiteContent = {
  strings: {
    "site.title": "Minecraft 联机小站",
    "site.welcome": "欢迎来到我们的方块世界",
    "site.intro": "",
    "site.copyright": "© 2026 Server Community.",
    "site.brandLogoUrl": "",
    "site.brandGlyph": "",
    "site.about": "",
    "site.icp": "",
    "terms.updatedAt": "2026-12-06",
    "terms.effectiveAt": "2026-12-06",
    "servers.heading": "全部服务器列表",
    "servers.description": "两个世界分别保存进度。",
    "server.java.name": "Java服",
    "server.bedrock.name": "基岩服",
    "server.java.description": "用于模组机械与铁路网络的长期协作建设。",
    "server.bedrock.description": "追踪最新基岩正式版，支持多端原版联机生存。",
    "server.java.address": "mc.example.com:25565",
    "server.bedrock.address": "mc.example.com:19132",
    "server.java.guide":
      "使用服务器对应的客户端整合包和 Java 21。首次进入用 /register 设置口令，之后用 /login 登录。",
    "server.bedrock.guide":
      "使用国际版基岩正式版，登录微软或 Xbox 账号。添加服务器时填写地址和端口。",
    "metrics.heading": "当前服务器状态",
    "posts.heading": "公告",
  },
};

export const defaultLayout: Layout = {
  sections: [
    {
      id: "welcome",
      type: "hero",
      visible: true,
    },
    {
      id: "servers",
      type: "servers",
      visible: true,
    },
    {
      id: "metrics",
      type: "metrics",
      visible: true,
    },
    {
      id: "posts",
      type: "announcements",
      visible: true,
    },
  ],
};
