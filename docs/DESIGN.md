# 宝可梦猜猜看（Pokémon Guess）架构与接口设计文档

> [!NOTE]
> 本文档记录最初的产品规格、6 级线索规则、数据模型与 API 契约。重构后的六边形 DDD 限界上下文与依赖边界请参见 [docs/DDD_ARCHITECTURE.md](./DDD_ARCHITECTURE.md)。

## 1. 核心需求与已确认决策总览

| 设计维度 | 已确认方案 |
| :--- | :--- |
| **产品形态** | 前后端分离 Web 应用（后端持有答案与图像处理防剧透，并暴露标准化更新接口） |
| **技术栈** | 全栈 TypeScript Monorepo（`pnpm`）：前端 React + Vite + Tailwind CSS；后端 Hono + `@hono/node-server` + SQLite (`better-sqlite3` + Drizzle ORM) + Sharp；共享严格 Zod Schema（零 `any`） |
| **等级与难度机制** | 单局内 **6 级递进解锁** + 三档难度：**简单**（Lv2 开局 / 6 次 / 0.8x）、**普通**（Lv1 开局 / 全 6 级 / 1.0x，每日挑战锁定）、**硬核**（Lv1 剪影随机镜像或旋转 / 4 次 / 跳过 50% 深度露身体 / 1.5x） |
| **线索推进方式** | 猜错自动推进下一级 + 允许主动点「要提示」跳过当前级；推进即扣减本局可得分数，耗尽机会后揭晓答案 |
| **视觉揭示（露身体）** | 服务端 Sharp 基于透明 PNG 渲染：剪影轮廓底图 + 逐步扩大的彩色局部揭示窗口（25% → 50%，单调递增且支持后续素材自定义焦点区域），前端无法访问未解锁阶段与原图 |
| **游戏模式** | **每日挑战**（全服同题、锁定普通档、可复制 Discord 战绩卡）+ **自由/无尽模式**（按世代/难度刷题、记录连胜） |
| **答题交互** | 自动补全搜索框（支持简/繁中文、英文、拼音、首字母、编号），提交仅判对错并推进线索，不剧透未解锁维度 |
| **图鉴范围** | Gen 1–9 全图鉴（1025 只标准形态），支持世代筛选；Schema 以 `slug` + `form_key` + `dex_number` 建模，预留地区形态/Mega/超极巨化扩展 |
| **临时素材与作品数据** | PokéAPI 本地同步脚本缓存基础数据与官方透明立绘；独立覆盖层内置热门宝可梦剧场版/作品记录，未覆盖到的自动降级为「初登场正作版本 + 特性 + 进化线索」兜底 |
| **后续更新接口** | 代码层 `AssetProvider` / `CatalogProvider` 抽象 + 鉴权 Admin REST API（单条/批量补丁、传图、自定义揭示区域）+ 本地目录批量导入 CLI |
| **登录与身份体系** | 支持 Discord OAuth2 登录（可选配置）：未配置或游客模式下可直接完整游玩；登录后优先展示指定社区服务器（`DISCORD_GUILD_ID`）的群昵称/群头像并上榜；管理员接口支持 Discord Admin 白名单（`ADMIN_DISCORD_USER_IDS`）+ 静态 `X-Admin-Api-Key` 双重鉴权 |
| **界面风格** | 任天堂图鉴画册风（Tactile Pokédex Editorial：默认暖象牙纸质浅色主题 + 暗夜图鉴深色主题切换 + 桌面端首屏无滚动布局） |

---

## 2. 系统架构与 Monorepo 目录规划

### 2.1 系统架构图

```mermaid
flowchart TD
    Browser["Web 前端 (React + Vite + Tailwind)"]
    API["后端 API (Hono + Node.js)"]
    Engine["游戏与 6 级线索引擎"]
    Mask["Sharp 图像遮罩管线 + 缓存"]
    Catalog["CatalogProvider (基础库 + 覆盖层合并)"]
    Assets["AssetProvider (LocalFS / S3 / HTTP)"]
    Admin["Admin API & 批量导入 CLI"]
    Sync["PokéAPI 离线同步 CLI"]
    DB[("SQLite (pokemon.db)")]
    FS[("本地素材目录 (data/assets)")]
    Discord["Discord OAuth2 & Guild Member API"]
    PokeAPI["PokéAPI (仅离线同步阶段访问)"]

    Browser <-->|"JSON API + Cookie"| API
    Browser -->|"受控阶段遮罩 PNG"| Mask
    API --> Engine
    API <-->|"OAuth2 登录 / 群昵称同步"| Discord
    Engine --> Catalog
    Engine --> Mask
    Mask --> Assets
    Catalog <--> DB
    Assets <--> FS
    Admin -->|"鉴权: Discord Admin / API Key"| Catalog
    Admin --> Assets
    Sync -->|"一次性/按需同步基础库"| PokeAPI
    Sync --> DB
    Sync --> FS
```

### 2.2 初始目录规划（已演进为六边形 DDD，详见 [DDD_ARCHITECTURE.md](./DDD_ARCHITECTURE.md)）

```text
pokemon-guess/
├── pnpm-workspace.yaml
├── package.json                    # 根脚本：dev / build / typecheck / lint / test / sync / import
├── tsconfig.base.json              # strict: true, noUncheckedIndexedAccess: true
├── eslint.config.mjs               # @typescript-eslint/no-explicit-any: "error"
├── .env.example                    # 环境变量模板（严禁提交真实密钥）
├── data/                           # 运行期持久化（.gitignore 忽略 db 与下载素材）
│   ├── pokemon.db                  # SQLite (WAL + foreign_keys=ON)
│   ├── assets/
│   │   ├── base/                   # PokéAPI 同步的透明官方立绘 ({slug}.png)
│   │   ├── custom/                 # Admin API / CLI 上传的自定义替换素材
│   │   └── cache/                  # Sharp 渲染后的阶段遮罩图缓存
│   └── seeds/
│       └── media-appearances.json  # 预置热门宝可梦剧场版/动画/衍生作品初始库（入库仓库）
├── packages/
│   └── shared/                     # 前后端共享类型、Zod Schema、常量与纯函数
│       └── src/
│           ├── schemas/            # catalog / session / auth / admin / leaderboard Zod schema
│           ├── game/               # 6 级配置、难度规则、计分公式、战绩分享卡生成
│           └── index.ts
├── apps/
│   ├── api/                        # 后端服务 (Hono + Drizzle + Sharp)
│   │   └── src/
│   │       ├── config/             # env 校验（Zod）
│   │       ├── db/                 # schema.ts / migrations / client.ts
│   │       ├── providers/
│   │       │   ├── assets/         # AssetProvider 接口 + LocalFsAssetProvider + S3/Http 预留适配器
│   │       │   └── catalog/        # CatalogProvider 接口 + SqliteMergedCatalogProvider
│   │       ├── services/
│   │       │   ├── authService.ts        # Discord OAuth2 + Session + Guild Nick
│   │       │   ├── imageMaskService.ts   # Sharp 剪影 / 25% / 50% / 硬核变换管线
│   │       │   ├── hintBuilder.ts        # 6 级线索组装 + 背景故事脱敏 + Lv6 降级兜底
│   │       │   ├── gameService.ts        # 每日/无尽开局、猜题判定、连胜与统计结算
│   │       │   ├── leaderboardService.ts # 每日榜 & 连胜榜（支持群内榜 / 全服榜）
│   │       │   └── adminService.ts       # 覆盖层更新、批量导入、缓存失效
│   │       ├── routes/             # auth / catalog / sessions / leaderboard / admin
│   │       ├── middleware/         # sessionAuth / adminAuth / errorHandler
│   │       ├── cli/
│   │       │   ├── syncPokeApi.ts  # PokéAPI 离线同步脚本（支持 --limit / --gen / --all）
│   │       │   └── importPack.ts   # 本地目录 + manifest.json 批量导入更新 CLI
│   │       └── index.ts
│   └── web/                        # 前端应用 (React + Vite + Tailwind)
│       └── src/
│           ├── api/                # 类型安全 Fetch 客户端
│           ├── components/
│           │   ├── stage/          # 「我是谁？」电子屏主舞台 + 遮罩揭露视图
│           │   ├── clues/          # 6 级线索翻牌卡片（字数、种族值条、脱敏故事、剧场版）
│           │   ├── input/          # 简/繁/英/拼音/编号搜索自动补全框
│           │   ├── result/         # 结算揭晓卡 + 一键复制 Discord 战绩卡
│           │   └── layout/         # 图鉴顶栏、Discord 登录态与群昵称徽章
│           └── pages/              # DailyPage / EndlessPage / LeaderboardPage / ProfilePage
```

---

## 3. 6 级线索引擎、难度规则与计分体系

### 3.1 6 级递进线索定义（默认管线）

所有线索均由服务端按 `session.currentStep` 动态裁剪下发，未解锁等级的字段在响应 JSON 中完全不存在。

| 等级 | 视觉形态 | 解锁文字/数值线索 | 基础分值 |
| :--- | :--- | :--- | :---: |
| **Lv1** | **纯剪影轮廓**（仅展示暗色轮廓） | 无文字线索（纯看外形） | `1000` |
| **Lv2** | 纯剪影轮廓 | **字数提示**：中文名长度（如 `3 字`）+ 英文名长度（如 `7 字母`）<br>**时代出身**：第 X 世代 + 初登场地区（如 `第 1 世代 · 关都地区`） | `800` |
| **Lv3** | **轻度露身体（~25%）**（剪影底图上揭开 1 个彩色焦点窗口） | **部分种族值**：种族值总和（BST）+ 2 项确定性挑选的单项数值（例如 `速度 90`、`特攻 50`） | `600` |
| **Lv4** | **深度露身体（~50%）**（在 Lv3 基础上单调扩大揭露范围） | **属性 & 分类**：宝可梦属性（如 `电`）+ 图鉴分类（如 `鼠宝可梦`） | `450` |
| **Lv5** | 深度露身体（~50%） | **脱敏背景故事**：中英文图鉴背景描述（自动正则脱敏自身简/繁/英文名及常见别名替换为 `███`）+ 追加展示至 **4 项种族值** | `300` |
| **Lv6** | 深度露身体（~50%） | **剧场版 / 作品出场记录**（列出参演剧场版、重要动画/特别篇角色说明）+ **终极提示**（英文首字母 + 进化阶段提示）<br>*兜底策略：若该宝可梦暂无剧场版覆盖记录，自动展示「初登场正作游戏版本 + 特性名称 + 进化链位置」* | `150` |

> [!TIP]
> 线索管线在后端以声明式 `StagePipeline` 数组实现，后续如需新增维度（例如「叫声/身高体重/蛋组」）或调整等级顺序，只需修改策略配置而无需改动核心状态机。

### 3.2 三档难度差异与每日挑战规则

| 难度档位 | 适用模式 | 阶段路径（共 N 次机会） | 图像变换 | 分数倍率 |
| :--- | :--- | :--- | :--- | :---: |
| **简单 (`easy`)** | 自由模式 | `[Lv2, Lv3, Lv4, Lv5, Lv6, Lv6+额外1次]`（共 **6** 次） | 无 | `0.8x` |
| **普通 (`normal`)** | **每日挑战（锁定）** / 自由模式 | `[Lv1, Lv2, Lv3, Lv4, Lv5, Lv6]`（共 **6** 次） | 无 | `1.0x` |
| **硬核 (`hard`)** | 自由模式 | `[Lv1, Lv2, Lv3, Lv5+Lv6文本合并]`（共 **4** 次，**跳过 Lv4 50% 深度露身体**） | 单局固定随机水平镜像或 `90°/180°/270°` 旋转（揭晓答案时复原） | `1.5x` |

### 3.3 推进与战绩分享卡规则

- **猜错**：记录所猜宝可梦（仅标记错误，不透露属性比对防剧透），推进至下一阶段。
- **主动要提示**：记录 `skip` 操作并推进至下一阶段，同样消耗 1 次机会并降低对应得分。
- **计分公式**：`finalScore = Math.round(stageBaseScore * difficultyMultiplier)`；未猜中为 `0` 分。
- **每日抽题**：按 `Asia/Shanghai` 自然日（`YYYY-MM-DD`）生成 `daily_challenges` 记录，基于服务端密钥做确定性伪随机并规避近 30 天已出宝可梦。
- **Discord 一键战绩卡示例**：
  ```text
  🔴 宝可梦猜猜看 · 每日挑战 2026-12-11
  ❌ ⏭️ ✅ ⬜ ⬜ ⬜  |  Lv3 猜中 · 600 分 🔥 连胜 5 天
  ```

---

## 4. 服务端图像遮罩管线（防剧透核心）

1. **受控图像 URL**：前端只拿到不透明会话接口 `GET /api/sessions/:sessionId/image?step=<n>`，无法得知 `slug`、`dexNumber` 或底层图片路径。
2. **严格阶段校验**：
   - 当 `status === 'playing'` 且请求的 `step > currentStep` 时返回 `403 Forbidden`。
   - 仅当 `status === 'won' | 'lost'` 时开放 `step=reveal` 返回高清彩色原图。
3. **Sharp 透明立绘处理流程**：
   - **非透明边界检测（Opaque Bounding Box）**：扫描透明 PNG 的 Alpha 通道（`alpha > 16`），计算宝可梦实际身体占用的最小包围盒与像素掩码，保证揭露区域一定落在身体有效像素上而非空白边距。
   - **纯剪影生成（Lv1 / Lv2）**：保留原图 Alpha，将 RGB 统一填充为深色剪影墨色（`#0F172A`），边缘抗锯齿。
   - **单调递进局部揭示（Lv3 25% → Lv4 50%）**：
     - 优先读取该宝可梦覆盖层里的 `revealRegions`（支持后续人工/脚本为自定义素材指定「先露尾巴、再露头部」等归一化圆形/多边形焦点）。
     - 若未配置 `revealRegions`，基于 `session.maskSeed` 在身体非透明区域内生成确定性圆形探照灯叠加蒙版：Lv3 覆盖约 `22%~28%` 有效身体像素，Lv4 在**完全保留 Lv3 已揭露区域**的基础上扩大半径/追加第二焦点至 `48%~55%`，实现流畅的渐进揭幕。
   - **硬核变换**：`hard` 模式下对 Lv1–Lv3 统一施加会话级确定的 `flop()` 或 `rotate(90|180|270)`。
   - **缓存键**：以 `(assetEtag, maskMode, maskSeed, hardcoreTransform)` 落盘/LRU 缓存，每日挑战全服共用同一 `maskSeed`，极大降低 CPU 消耗。

---

## 5. 数据库 Schema（SQLite + Drizzle ORM）

采用**「基础同步表 + 独立覆盖表」双层隔离架构**，保证任何时候重跑 PokéAPI 同步脚本都不会覆盖你后续上传的自定义立绘、剧场版记录与遮罩焦点。

```mermaid
erDiagram
    pokemon_base ||--o| pokemon_overrides : "slug (1:0..1 覆盖合并)"
    pokemon_base ||--o{ daily_challenges : "pokemon_slug"
    pokemon_base ||--o{ game_sessions : "pokemon_slug"
    users ||--o{ auth_sessions : "discord_id"
    users ||--o{ game_sessions : "user_id (可空, 支持游客)"
    users ||--|| user_stats : "discord_id"
```

### 核心表字段说明

1. **`pokemon_base`**（PokéAPI 同步写入，只读给引擎）
   - `slug` (`TEXT PK`, 如 `pikachu`, 预留 `vulpix-alola`)、`dex_number` (`INTEGER`)、`form_key` (`TEXT DEFAULT 'default'`)、`is_default_form` (`INTEGER`)
   - `generation` (`INTEGER 1..9`)、`region_zh`、`region_en`
   - `name_zh_hans`、`name_zh_hant`、`name_en`、`pinyin`、`pinyin_initials`、`aliases_json`
   - `genus_zh`、`genus_en`、`types_json`、`stats_json` (`{hp,atk,def,spa,spd,spe,bst}`)、`abilities_json`
   - `debut_games_json`、`evolution_hint_zh`、`flavor_texts_zh_json`、`flavor_texts_en_json`
   - `base_asset_key` (`TEXT`, 默认 `base/{slug}.png`)、`synced_at`
2. **`pokemon_overrides`**（Admin API / CLI / 预置剧场版补丁写入，优先级高于 `pokemon_base`）
   - `slug` (`TEXT PK FK`)、`enabled` (`INTEGER DEFAULT 1`)
   - `custom_names_json`、`custom_aliases_json`
   - `custom_lore_zh` (`TEXT`, 可替换或追加脱敏背景故事)
   - `media_appearances_json` (`TEXT`, JSON 数组：`[{ type: 'movie'|'anime'|'manga'|'game'|'other', title, year?, roleNote? }]`)
   - `custom_extra_hints_json` (`TEXT`, 预留自定义补充线索)
   - `custom_asset_key` (`TEXT`, 上传新图后指向 `custom/{slug}-{hash}.png`)
   - `reveal_regions_json` (`TEXT`, 可选自定义「露身体」焦点坐标：`{ stage3: [{cx,cy,r}], stage4: [{cx,cy,r}] }`)
   - `updated_by` (`TEXT`, Discord ID 或 `cli`/`seed`)、`updated_at`
3. **`users`**
   - `discord_id` (`TEXT PK`)、`username`、`global_name`、`guild_nick`、`avatar_url`、`guild_avatar_url`、`is_guild_member` (`INTEGER`)、`created_at`、`last_login_at`
4. **`auth_sessions`**
   - `id` (`TEXT PK`, 随机高熵 Token Hash)、`discord_id` (`TEXT FK`)、`expires_at`、`created_at`
5. **`daily_challenges`**
   - `date_key` (`TEXT PK`, `YYYY-MM-DD`)、`pokemon_slug` (`TEXT FK`)、`mask_seed` (`TEXT`)、`created_at`
6. **`game_sessions`**
   - `id` (`TEXT PK` UUID)、`mode` (`daily|endless`)、`date_key` (`TEXT nullable`)、`difficulty` (`easy|normal|hard`)、`generations_json`
   - `user_id` (`TEXT FK nullable`)、`guest_token` (`TEXT nullable`)
   - `pokemon_slug` (`TEXT FK`)、`mask_seed`、`hardcore_transform`、`stage_plan_json`、`current_step` (`INTEGER`)
   - `guesses_json` (`[{ step, action: 'guess'|'hint', guessedSlug?, guessedName?, isCorrect, at }]`)
   - `status` (`playing|won|lost`)、`score` (`INTEGER`)、`started_at`、`finished_at`
7. **`user_stats`**
   - `discord_id` (`TEXT PK FK`)、`daily_played`、`daily_won`、`daily_streak`、`daily_max_streak`、`daily_last_date`
   - `endless_played`、`endless_won`、`endless_streak`、`endless_max_streak`、`total_score`、`best_score`、`updated_at`

---

## 6. 后续更新机制与可替换接口规范

### 6.1 代码层双 Provider 抽象

- **`AssetProvider` 接口**：
  ```ts
  export interface AssetObject {
    buffer: Buffer;
    etag: string;
    contentType: 'image/png' | 'image/webp';
  }

  export interface AssetProvider {
    get(assetKey: string): Promise<AssetObject | null>;
    put(assetKey: string, data: Buffer, contentType: 'image/png' | 'image/webp'): Promise<{ assetKey: string; etag: string }>;
    delete(assetKey: string): Promise<void>;
    exists(assetKey: string): Promise<boolean>;
  }
  ```
  - 默认实现：`LocalFsAssetProvider`（读写 `data/assets/`）。
  - 扩展切换：通过 `ASSET_PROVIDER=local|s3|http` 工厂注入，后续迁至 Cloudflare R2 / AWS S3 / 阿里云 OSS 或远端图片网关时，游戏与遮罩引擎**零改动**。
- **`CatalogProvider` 接口**：
  - 默认实现：`SqliteMergedCatalogProvider`（自动合并 `pokemon_base` + `pokemon_overrides`，执行名称脱敏与 Lv6 剧场版兜底逻辑）。
  - 后续可替换为对接外部 CMS / Headless API 的实现。

### 6.2 鉴权 Admin REST API（`/api/admin/*`）

- **双重鉴权**：支持 **方式 A**：已登录 Discord 会话且 `discord_id ∈ ADMIN_DISCORD_USER_IDS`（逗号分隔管理员 Discord ID 列表）；**方式 B**：请求头 `X-Admin-Api-Key: <ADMIN_API_KEY>`（适合自动化脚本与第三方同步）。
- **核心接口**：
  - `GET /api/admin/pokemon/:slug` — 查看基础数据、当前覆盖补丁及最终合并预览
  - `PATCH /api/admin/pokemon/:slug/override` — 单条更新背景故事、剧场版/作品列表、别名、自定义露身体焦点、启用状态
  - `POST /api/admin/pokemon/overrides/batch` — 批量幂等 Upsert JSON 补丁数组（Zod 严格校验）
  - `PUT /api/admin/pokemon/:slug/asset` — `multipart/form-data` 上传替换图片（自动校验 PNG/WebP 及尺寸、写入 `AssetProvider`、自动失效该宝可梦旧遮罩缓存）
  - `DELETE /api/admin/pokemon/:slug/override` — 清除覆盖层，一键回退至 PokéAPI 基础素材
  - `POST /api/admin/daily/:dateKey` — 手动指定未来某日的每日挑战题目（如节日/主题活动）

### 6.3 CLI 数据同步与离线打包导入

- **临时图鉴同步**：
  ```bash
  # 快速抽样验证（前 50 只 + 热门剧场版样例）
  NODE_USE_ENV_PROXY=1 pnpm run sync:pokeapi -- --limit 50
  # 全量同步 Gen 1–9（1025 只 + 官方透明立绘，断点续传/幂等）
  NODE_USE_ENV_PROXY=1 pnpm run sync:pokeapi -- --all
  ```
- **后续自定义素材包批量导入**：
  ```bash
  pnpm run import:pack -- ./my-custom-pack --dry-run
  pnpm run import:pack -- ./my-custom-pack
  ```
  目录约定：`manifest.json`（按 `slug` 或 `dexNumber` 声明 `customLoreZh`、`mediaAppearances`、`revealRegions`、`assetFile`）+ `images/` 目录图片文件，校验通过后事务写入并刷新遮罩缓存。

---

## 7. Discord OAuth2 登录与鉴权流程

通过环境变量配置自己的 Discord OAuth2 Application（`DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`）及可选目标社区服务器（`DISCORD_GUILD_ID`）。

> [!IMPORTANT]
> **前置配置项（不会写入仓库）**：正式联调 Discord OAuth2 登录前，需在 Discord Developer Portal 创建或选择 Application，获取 `Client ID` 与 `Client Secret` 并添加 `Redirects` 回调地址（如 `http://localhost:3001/api/auth/discord/callback` 及 `https://your-domain.example.com/api/auth/discord/callback`），填入本地 `.env` 的 `DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET` 与 `DISCORD_REDIRECT_URI`；若未配置密钥，应用以纯游客模式优雅启动。

```mermaid
sequenceDiagram
    participant U as 玩家浏览器
    participant API as 后端 API (Hono)
    participant D as Discord OAuth2 / API
    participant DB as SQLite

    U->>API: GET /api/auth/discord
    API-->>U: 302 跳转 Discord 授权页 (带 HttpOnly state 防 CSRF, scope=identify guilds.members.read)
    U->>D: 确认授权
    D-->>U: 302 回调 /api/auth/discord/callback?code=...&state=...
    U->>API: 携带 code + state Cookie
    API->>D: POST /oauth2/token 换取 access_token
    API->>D: GET /users/@me 获取基础身份
    API->>D: GET /users/@me/guilds/{DISCORD_GUILD_ID}/member (查询群昵称/群头像)
    alt 属于目标服务器成员
        D-->>API: 返回 nick & guild avatar
    else 非群成员 (404)
        D-->>API: 404 → 自动降级使用全局用户名/头像
    end
    API->>DB: Upsert users + 创建 auth_sessions (不落盘 OAuth token)
    API-->>U: Set-Cookie (HttpOnly, SameSite=Lax) + 302 回前端
```

- **游客体验**：未登录时前端自动维护匿名 `guestToken`，可完整游玩每日挑战与自由模式；结算页引导「Discord 登录同步战绩并上排行榜」。
- **身份展示优先级**：`guild_nick ?? global_name ?? username`；头像优先 `guild_avatar_url ?? avatar_url`。

---

## 8. 对外业务 API 契约

| 分组 | 方法与路径 | 说明 |
| :--- | :--- | :--- |
| **认证** | `GET /api/auth/discord` | 发起 Discord OAuth2 登录 |
| | `GET /api/auth/discord/callback` | 处理回调、同步群昵称并签发会话 Cookie |
| | `GET /api/auth/me` | 返回当前登录用户信息（含 `isAdmin` / `isGuildMember`）或 `null` |
| | `POST /api/auth/logout` | 销毁会话并清除 Cookie |
| **搜索索引** | `GET /api/catalog/index` | 返回防剧透轻量搜索表（仅含 `slug, dexNumber, nameZhHans, nameZhHant, nameEn, pinyin, pinyinInitials, generation`），支持 ETag 强缓存 |
| **游戏对局** | `POST /api/sessions` | 开启新对局（`mode: 'daily' \| 'endless'`, `difficulty`, `generations?`）；每日模式同日幂等返回已有进行中/已完成对局 |
| | `GET /api/sessions/:id` | 获取对局状态、已解锁阶段线索、已猜记录；仅结束后返回完整 `answer` |
| | `GET /api/sessions/:id/image?step=<n>` | 服务端渲染的遮罩 PNG（阶段门禁校验，`step=reveal` 仅结束后可用） |
| | `POST /api/sessions/:id/guess` | 提交猜测 `{ pokemonSlug }`，返回是否猜中、更新后的线索与得分 |
| | `POST /api/sessions/:id/hint` | 主动跳过并解锁下一级线索 |
| **榜单与统计** | `GET /api/leaderboard/daily?date=YYYY-MM-DD&scope=guild\|all` | 每日挑战榜单（按得分降序、步数升序、耗时升序） |
| | `GET /api/leaderboard/endless?scope=guild\|all` | 自由模式最高连胜 / 累计得分榜 |
| | `GET /api/me/stats` | 当前登录用户的每日/无尽战绩统计与近期对局记录 |

---

## 9. 前端交互设计（现代图鉴终端风）

- **顶栏（Pokédex Header）**：左侧标志性蓝/红/黄/绿图鉴状态指示灯 + 标题；中部模式切换（`每日挑战` / `自由练习` / `排行榜`）；右侧 Discord 登录按钮或玩家群昵称+头像徽章。
- **主猜图舞台（响应式双栏 / 移动端上下布局）**：
  - **视觉展示屏**：内置经典「我是谁？」动态放射网格底纹，展示当前阶段服务端渲染图；底部附 `Lv1 → Lv6` 能量格进度条、剩余机会数、本级可得分数与难度徽章（硬核模式额外提示「剪影已变换」）。
  - **线索档案面板**：已解锁的每一级线索以卡片流依次展开（Lv2 中英文字数胶囊 + 世代徽章、Lv3/5 种族值彩色进度条、Lv4 属性徽章、Lv5 脱敏图鉴手记框、Lv6 剧场版胶片标签卡）。
  - **答题操作区**：即时前端过滤联想输入框（支持输入 `皮卡丘` / `pikachu` / `pkq` / `25` 匹配），键盘上下键选择 + Enter 提交；右侧配「要提示（下一级）」二次确认/直观扣分提示按钮。
- **结算与分享弹窗**：播放彩色高清立绘揭晓动画，展示完整中文/英文名、世代、属性、种族值雷达/条、作品记录，提供「一键复制 Discord 战绩卡」与「下一题」按钮。

---

## 10. 实施里程碑与验证计划（TDD + 真实 E2E）

确认本方案后，按以下 4 个阶段推进（严格遵循零 `any`、先写测试后实现、真实验证不跳过）：

1. **阶段 1：Monorepo 底座 + Schema + 双 Provider + 同步/导入 CLI**
   - 搭建 `packages/shared`、`apps/api`、`apps/web` 与 strict ESLint / TypeScript / Vitest。
   - 落地 SQLite 7 张表、`LocalFsAssetProvider`、`SqliteMergedCatalogProvider`、预置热门剧场版种子、`sync:pokeapi` 与 `import:pack` CLI。
   - 验收：单元测试全绿 + 真实同步一批 PokéAPI 数据与官方透明立绘成功落盘。
2. **阶段 2：6 级线索引擎 + Sharp 图像遮罩 + 防剧透会话 API + Admin API**
   - 实现 `ImageMaskService`（剪影、25%→50% 单调渐进揭示、自定义焦点覆盖、硬核旋转/镜像）、`HintBuilder`（脱敏正则、Lv6 降级兜底）、`GameService`、Admin REST API（含上传替换图片与缓存失效）。
   - 验收：全套单测与集成测试（覆盖防剧透越级访问 403、脱敏校验、单调揭露像素占比断言、覆盖层合并与热更新）全绿。
3. **阶段 3：Discord OAuth2 登录 + 排行榜 + 任天堂图鉴画册风前端**
   - 落地 Discord OAuth2（含群昵称同步与游客降级）、每日/连胜排行榜（群内榜 + 全服榜）。
   - 完成前端 React 任天堂图鉴画册风 UI（每日挑战、自由模式、联想搜索、线索档案卡墙、结算分享卡、排行榜、浅色/深色双主题与响应式适配）。
4. **阶段 4：全链路 E2E 验证与文档收口**
   - 真实启动前后端与 SQLite，连续运行多轮真实 HTTP/渲染 E2E 验证（含 PokéAPI 同步、完整 6 级猜图流程、图片输出核验、Admin API 换图即时生效、以及如提供密钥后的真实 Discord OAuth2 连通验证）。
