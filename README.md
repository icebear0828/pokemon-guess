# 宝可梦猜猜看 · Pokémon Guess

[![CI](https://github.com/icebear0828/pokemon-guess/actions/workflows/ci.yml/badge.svg)](https://github.com/icebear0828/pokemon-guess/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-red.svg)](./LICENSE)

一款前后端分离、服务端防剧透、采用 **六边形 DDD 架构** 与 **任天堂图鉴画册风（Tactile Pokédex Editorial）** 设计的全世代宝可梦渐进式猜图 Web 应用（支持 Gen 1–9 共 1025 只宝可梦）。

*A full-stack, anti-spoiler Pokémon progressive guessing game built with Hexagonal DDD, server-side Sharp image masking, Gen 1–9 catalog sync, and a Tactile Pokédex Editorial dual-theme UI.*

---

## 核心特性 · Features

- **6 级递进猜图引擎（6-Stage Progressive Ladder）**
  - **Lv1（1000 分）**：纯暗色剪影轮廓，纯凭外形辨认
  - **Lv2（800 分）**：中英文字数槽位 + 初登场世代与地区
  - **Lv3（600 分）**：服务端局部揭开约 **25%** 彩色身体窗口 + 种族值总和（BST）与 2 项数值
  - **Lv4（450 分）**：在 Lv3 基础上**单调扩大**至约 **50%** 彩色身体窗口 + 属性与图鉴分类
  - **Lv5（300 分）**：自动正则脱敏（`███`）的中英文图鉴背景故事 + 追加展示至 4 项种族值
  - **Lv6（150 分）**：预置热门宝可梦**剧场版 / 动画 / 作品出场记录**（无记录时自动降级展示「初登场正作版本 + 特性 + 进化阶段」）+ 英文首字母终极提示
- **三档难度体系（Difficulty Tiers）**
  - **简单（`easy` · `0.8x`）**：Lv2 开局，6 次机会（含 Lv6 额外机会）
  - **普通（`normal` · `1.0x`）**：Lv1–Lv6 标准 6 级递进（每日挑战锁定）
  - **硬核（`hard` · `1.5x`）**：仅 4 次机会、剪影随机水平镜像或 `90°/180°/270°` 旋转、**跳过 Lv4 50% 深度露身体**
- **服务端防剧透图像遮罩管线（Anti-Spoiler Sharp Pipeline）**
  - 自动扫描透明 PNG 非透明像素包围盒（`alpha > 16`），确保揭露窗口精准命中宝可梦主体
  - Lv3 → Lv4 严格单调递增揭露，支持为自定义素材指定归一化圆形焦点坐标（`revealRegions`）
  - 越级请求 `step > currentStep` 或未结束请求 `step=reveal` 一律返回 `403 Forbidden`，响应 `ETag` 使用不透明 HMAC 摘要防止泄露目标 `slug`
- **任天堂图鉴画册风双主题 UI（Tactile Pokédex Editorial UI）**
  - 默认**暖象牙田野图鉴浅色主题** + **暗夜典藏深色主题**一键切换，高对比度标本展示底板保证深色剪影在双主题下都清晰锐利
  - 1280×800 桌面端**首屏免滚动**展示标本舞台、阶段进度、联想搜索输入（支持简/繁中文、英文、全拼、拼音首字母、图鉴编号）与渐进线索档案卡
- **每日挑战、无尽练习、Discord 登录与战绩分享卡**
  - 每日挑战按 `Asia/Shanghai` 自然日全服同题（规避近 30 天重复），结束可一键复制防剧透 Discord 战绩卡
  - 支持免登录游客完整试玩；配置 Discord OAuth2 后自动同步社区服务器群昵称/头像，支持「群内榜 / 全服榜」切换
- **双层数据隔离与可热更新覆盖体系**
  - SQLite `pokemon_base`（PokéAPI 同步）与 `pokemon_overrides`（剧场版补丁 / 自定义文案 / 自定义立绘 / 自定义揭示区域）完全隔离，重复同步永不覆盖人工修改
  - 内置鉴权 Admin REST API 与离线素材包批量导入 CLI（`import:pack`）

---

## 架构概览 · Architecture

项目采用 `pnpm` 全栈 TypeScript Monorepo（严格模式、零 `any`），后端与前端均遵循 **Hexagonal DDD** 分层，并由 `eslint.config.mjs` 的 `no-restricted-imports` 规则在 CI 中自动守护架构边界。

```text
pokemon-guess/
├── packages/shared/              # @pokemon/shared：Zod DTO 契约、6 级规则、计分公式、Discord 战绩卡
├── apps/api/                     # @pokemon/api：Hono + Drizzle(SQLite) + Sharp
│   └── src/
│       ├── domain/               # 100% 纯 TS 限界上下文（catalog / game / identity / ranking / shared）
│       ├── application/          # 用例编排层（Use Cases）
│       ├── infrastructure/       # 驱动适配器（SQLite / LocalFS·S3·HTTP Storage / Sharp / Discord / PokéAPI）
│       ├── interfaces/           # 驾驶适配器（Hono HTTP 路由 & CLI 入口）
│       └── composition/          # 依赖注入组合根
├── apps/web/                     # @pokemon/web：React 19 + Vite 8 + Tailwind CSS v4 + TanStack Query
│   └── src/
│       ├── domains/              # 按 catalog / game / identity / ranking 划分（model/ 为纯 TS）
│       ├── shared/               # 双主题 ThemeProvider、Zod Fetch 客户端与通用画册风组件
│       └── pages/                # DailyPage / EndlessPage / LeaderboardPage
├── data/seeds/                   # 入库仓库的 102 只热门宝可梦剧场版/作品预置种子
└── docs/
    ├── DDD_ARCHITECTURE.md       # 六边形 DDD 限界上下文、聚合、端口与边界规则详解
    └── DESIGN.md                 # 原始产品规格、数据库 Schema 与 API 契约
```

详细架构与 Mermaid 图表请阅读 **[docs/DDD_ARCHITECTURE.md](./docs/DDD_ARCHITECTURE.md)**。

---

## 快速开始 · Quick Start

### 环境要求

- **Node.js** `>= 22`
- **pnpm** `10.30.3`（推荐通过 `corepack enable` 启用）

### 1. 安装依赖与配置环境变量

```bash
git clone https://github.com/icebear0828/pokemon-guess.git
cd pokemon-guess

corepack enable
pnpm install

cp .env.example .env
```

> 默认情况下即使不填 `DISCORD_CLIENT_SECRET`，后端也会以**纯游客模式**正常启动，无需额外密钥即可本地体验全部游戏功能。

### 2. 同步宝可梦图鉴数据与官方透明立绘（PokéAPI CLI）

```bash
# 快速体验：同步前 50 只 + 自动导入预置剧场版种子（幂等可重跑）
pnpm run sync:pokeapi -- --limit 50

# 按世代或指定编号同步
pnpm run sync:pokeapi -- --gen 1,2 --concurrency 8
pnpm run sync:pokeapi -- --ids 25,6,94,133,150,249,384,448,658,888,1007

# 全量同步 Gen 1–9（1025 只标准形态 + 透明立绘）
pnpm run sync:pokeapi -- --all --concurrency 12
```

> 如需通过代理访问外部 API，可在命令前加 `NODE_USE_ENV_PROXY=1`（Node 22+ 原生支持读取 `HTTP_PROXY`/`HTTPS_PROXY`）。

### 3. 启动前后端开发服务

```bash
pnpm run dev
```

- Web 前端：`http://localhost:5173`（Vite 自动将 `/api` 代理至 `http://localhost:3001`）
- API 后端：`http://localhost:3001`（健康检查：`GET http://localhost:3001/api/health`）

---

## 自定义素材包导入 · Custom Asset Pack CLI

支持通过本地目录批量导入自定义立绘、剧场版/作品记录、背景故事与局部揭示焦点坐标：

```text
my-custom-pack/
├── manifest.json
└── images/
    └── pikachu.png
```

`manifest.json` 示例：

```json
{
  "version": 1,
  "name": "Movie Special Pack",
  "items": [
    {
      "slug": "pikachu",
      "customLoreZh": "两颊带有储电囊的经典伙伴。",
      "mediaAppearances": [
        { "type": "movie", "title": "剧场版 宝可梦：就决定是你了！", "year": 2017, "roleNote": "主角搭档" }
      ],
      "revealRegions": {
        "stage3": [{ "cx": 0.65, "cy": 0.45, "r": 0.22 }],
        "stage4": [{ "cx": 0.65, "cy": 0.45, "r": 0.22 }, { "cx": 0.42, "cy": 0.32, "r": 0.24 }]
      },
      "assetFile": "images/pikachu.png"
    }
  ]
}
```

运行校验与导入：

```bash
# 先干跑校验 manifest Schema 与图片格式
pnpm run import:pack -- ./my-custom-pack --dry-run

# 事务写入覆盖层与自定义图片
pnpm run import:pack -- ./my-custom-pack
```

---

## Admin REST API

`/api/admin/*` 支持两种鉴权方式：已登录的管理员 Discord 会话（`ADMIN_DISCORD_USER_IDS`）或静态请求头 `X-Admin-Api-Key: <ADMIN_API_KEY>`。

| 方法与路径 | 说明 |
| :--- | :--- |
| `GET /api/admin/pokemon/:slug` | 查看基础数据、当前覆盖层及合并结果预览 |
| `PATCH /api/admin/pokemon/:slug/override` | 单条更新背景故事、作品列表、别名、自定义揭示区域或启用状态 |
| `POST /api/admin/pokemon/overrides/batch` | 批量幂等 Upsert 覆盖层补丁数组 |
| `PUT /api/admin/pokemon/:slug/asset` | `multipart/form-data` 上传 PNG/WebP 替换立绘并自动失效旧遮罩缓存 |
| `DELETE /api/admin/pokemon/:slug/override` | 清除覆盖层，一键回退至 PokéAPI 基础数据与立绘 |
| `POST /api/admin/daily/:dateKey` | 手动指定某日（`YYYY-MM-DD`）的每日挑战题目 |

---

## Discord OAuth2 配置指南

1. 在 [Discord Developer Portal](https://discord.com/developers/applications) 创建 Application 并进入 **OAuth2** 页面。
2. 添加 Redirect URI：
   - 本地开发：`http://localhost:3001/api/auth/discord/callback`
   - 线上部署：`https://your-domain.example.com/api/auth/discord/callback`
3. 在 `.env` 中填入：
   ```env
   DISCORD_CLIENT_ID=your_discord_client_id
   DISCORD_CLIENT_SECRET=your_discord_client_secret
   DISCORD_GUILD_ID=your_discord_guild_id
   DISCORD_REDIRECT_URI=http://localhost:3001/api/auth/discord/callback
   ADMIN_DISCORD_USER_IDS=your_admin_user_id_1,your_admin_user_id_2
   ```
4. 授权范围仅需 `identify guilds.members.read`；若用户不属于目标 `DISCORD_GUILD_ID` 服务器，系统自动降级展示其 Discord 全局用户名与头像，不落盘 OAuth Access Token。

---

## 开发、测试与部署 · Development & Deployment

### 全量验证命令

```bash
pnpm run typecheck   # 全工作区 TypeScript 严格类型检查
pnpm run lint        # ESLint（零警告、零 any、六边形 DDD 依赖边界校验）
pnpm test            # Vitest 单元测试与集成测试（shared / api / web）
pnpm run build       # 构建全部生产产物
```

### 生产部署

仓库提供可复用的部署脚本 `scripts/deploy.sh`，不硬编码任何服务器地址或域名，部署目标通过环境变量或本地 `git config`（不入库）注入：

```bash
# 方式 1：环境变量
DEPLOY_HOST=your-ssh-host DEPLOY_PUBLIC_URL=https://your-domain.example.com bash scripts/deploy.sh

# 方式 2：写入本地 .git/config（不会提交到 Git）
git config deploy.sshHost your-ssh-host
git config deploy.publicUrl https://your-domain.example.com
bash scripts/deploy.sh
```

服务端运行产物为纯 Node ESM（`node apps/api/dist/src/index.js`），前端静态产物位于 `apps/web/dist/`，推荐通过 Caddy / Nginx 反向代理 `/api/*` 至后端并托管静态前端资源。

---

## 许可与声明 · License & Disclaimer

- 源代码基于 [MIT License](./LICENSE) 开源。
- 本项目为非营利爱好者作品；Pokémon 及相关宝可梦名称、形象与商标均归 Nintendo / Creatures Inc. / GAME FREAK inc. / The Pokémon Company 所有。图鉴基础数据与官方立绘通过公开 [PokéAPI](https://pokeapi.co/) 离线同步获取，不直接打包在代码仓库中。
