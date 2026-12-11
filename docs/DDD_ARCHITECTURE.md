# Hexagonal DDD Architecture (`pokemon-guess`)

本文档说明 **宝可梦猜猜看（Pokémon Guess）** 后端与前端的领域驱动设计（Domain-Driven Design）与六边形架构（Ports & Adapters）分层规范、限界上下文建模及自动化架构守护规则。

---

## 1. 架构总览与依赖倒置规则

系统采用 **Monorepo + Hexagonal Architecture（六边形架构）**，核心原则为 **依赖方向严格向内收敛**：

- **Shared Kernel (`packages/shared`)**：前后端共享的严格 Zod DTO 契约、6 级递进规则常量、计分公式与 Discord 战绩卡纯函数。
- **Backend (`apps/api`)**：划分为 4 个清晰层次：
  1. `domain/` — 100% 纯 TypeScript 领域模型（聚合根、实体、值对象、领域策略、端口接口与领域错误）。**零外部框架/驱动/IO 依赖**。
  2. `application/` — 用例编排层（Use Cases），仅依赖 `domain/` 与 `@pokemon/shared`，通过端口接口协作完成业务流程。
  3. `infrastructure/` — 驱动适配器（Driven Adapters）：SQLite/Drizzle 仓储、本地/S3/HTTP 素材存储、Sharp 图像遮罩引擎、Discord OAuth2 客户端、PokéAPI 抓取器、加密签名器与环境配置。
  4. `interfaces/` — 驾驶适配器（Driving Adapters）：极薄的 Hono HTTP 路由层与 CLI 命令入口，只负责参数解析、鉴权提取、调用 Use Case 以及将 `DomainError` 映射为 HTTP 状态码。
  5. `composition/` — 组合根（Composition Root），在进程启动时实例化所有适配器并注入各 Use Case。
- **Frontend (`apps/web`)**：按相同业务域划分为 `domains/{catalog,game,identity,ranking}/`，其中 `domains/*/model/` 为 100% 纯 TypeScript（禁止引入 React / TanStack Query / Lucide 等 UI 框架）。

```mermaid
flowchart TB
    subgraph Driving["Interfaces (Driving Adapters)"]
        HTTP["Hono HTTP Routes<br/>interfaces/http/*"]
        CLI["CLI Entrypoints<br/>interfaces/cli/{syncPokeApi,importPack}"]
    end

    subgraph Composition["Composition Root"]
        Container["composition/container.ts"]
    end

    subgraph App["Application Layer (Use Cases)"]
        UC_Cat["catalog/* Use Cases"]
        UC_Game["game/* Use Cases"]
        UC_Id["identity/* Use Cases"]
        UC_Rank["ranking/* Use Cases"]
    end

    subgraph Domain["Domain Layer (100% Pure TypeScript)"]
        BC_Cat["Catalog Context<br/>PokemonEntry · LoreRedactor · Ports"]
        BC_Game["Game Context<br/>GameSession · DailyChallenge · Policies · Ports"]
        BC_Id["Identity Context<br/>DiscordUser · AuthSession · AdminAccessPolicy · Ports"]
        BC_Rank["Ranking Context<br/>PlayerStats · Ports"]
        SharedDom["domain/shared<br/>DomainError · ClockPort · IdGeneratorPort · HmacSignerPort"]
    end

    subgraph Infra["Infrastructure (Driven Adapters)"]
        SQLite["SQLite + Drizzle Repositories<br/>infrastructure/persistence/sqlite/*"]
        Storage["AssetStorage (LocalFS / S3 / HTTP)<br/>infrastructure/storage/*"]
        Sharp["SharpImageMaskRenderer<br/>infrastructure/imaging/*"]
        Discord["DiscordOAuthAdapter<br/>infrastructure/discord/*"]
        PokeAPI["PokeApiHttpAdapter<br/>infrastructure/pokeapi/*"]
        Sec["NodeCryptoSigner · SystemClock<br/>infrastructure/security/*"]
    end

    HTTP --> App
    CLI --> App
    App --> Domain
    Infra -. implements Ports .-> Domain
    Container --> Infra
    Container --> App
    Container --> HTTP
```

---

## 2. 限界上下文地图（Bounded Contexts）

系统划分为四个低耦合的限界上下文，共享内核为 `domain/shared` 与 `@pokemon/shared`：

```mermaid
flowchart LR
    Catalog["Catalog Context<br/>(图鉴与素材覆盖层)"]
    Game["Game Context<br/>(6 级猜图对局与防剧透)"]
    Identity["Identity Context<br/>(Discord OAuth2 与管理员策略)"]
    Ranking["Ranking Context<br/>(连胜统计与群内/全服榜单)"]

    Game -->|"reads PokemonEntry & Asset"| Catalog
    Game -->|"emits finished outcome"| Ranking
    Game -->|"reads actor identity (user / guest)"| Identity
    Ranking -->|"reads trainer display profile"| Identity
```

### 2.1 Shared Kernel (`apps/api/src/domain/shared/`)
- **`DomainError`**：HTTP 无关的类型化业务错误，携带 `code` 与语义分类（`NOT_FOUND` | `FORBIDDEN` | `CONFLICT` | `VALIDATION` | `UNAUTHORIZED` | `UNAVAILABLE`），由 `interfaces/http/middleware/errorHandler.ts` 统一翻译为标准 HTTP 响应。
- **基础设施抽象端口**：
  - `ClockPort`（可控时间源，便于测试跨日连胜与每日挑战切换）
  - `IdGeneratorPort`（UUID / 随机高熵令牌生成）
  - `HmacSignerPort`（HMAC-SHA256 签名与恒定时间比对，用于每日抽题与防剧透不透明 ETag）

### 2.2 Catalog Context (`domain/catalog` & `application/catalog`)
负责 Gen 1–9 宝可梦基础资料与自定义覆盖层（剧场版记录、自定义立绘、局部揭示焦点）的双层合并与检索。

- **Aggregate Root**：`PokemonEntry`
  - 封装基础记录（`pokemon_base`）与覆盖补丁（`pokemon_overrides`）的合并不变式。
  - 核心行为：`getAssetKey()`、`getDisplayNames()`、`getEffectiveLore()`、`getEffectiveAliases()`、`toSearchItem()`（仅暴露防剧透 8 字段）、`isPlayable()`。
- **Domain Service**：`LoreRedactor`
  - 对背景故事、剧场版标题与自定义提示执行确定性脱敏，将目标宝可梦自身的简/繁中文名、英文名（忽略大小写）与别名全部替换为 `███`，杜绝文本侧漏题。
- **Ports**：
  - `PokemonCatalogRepository`（合并查询、防剧透搜索索引、覆盖层单条/批量 upsert、回退删除）
  - `AssetStoragePort`（`get` / `put` / `delete` / `exists` + ETag）
  - `MediaSeedSourcePort`（读取预置剧场版 JSON 种子）
  - `PokeApiSourcePort`（离线同步 PokéAPI 外部数据源）
- **Use Cases**：
  - `GetCatalogSearchIndexUseCase`
  - `GetPokemonAdminDetailUseCase`
  - `UpdatePokemonOverrideUseCase`
  - `BatchUpsertOverridesUseCase`
  - `UploadPokemonAssetUseCase`（校验图片并触发遮罩缓存失效）
  - `ResetPokemonOverrideUseCase`
  - `ImportPackUseCase`
  - `SyncPokeApiUseCase`

### 2.3 Game Context (`domain/game` & `application/game`)
负责每日挑战与无尽模式的对局生命周期、6 级线索渐进解锁与防剧透门禁。

- **Aggregate Root**：`GameSession`
  - 工厂与重建：`GameSession.start(...)`、`GameSession.reconstitute(snapshot)`、`toSnapshot()`。
  - 状态机不变式：
    - `submitGuess(guessedPokemon, clock)`：对已结束或重复猜测抛出 `DomainError('CONFLICT')`；命中立即结算分数并进入 `won`，未命中推进阶段直至耗尽机会进入 `lost`。
    - `requestHint(clock)`：主动跳过当前阶段并消耗 1 次机会。
    - `assertCanAccessImageStep(step)`：进行中请求 `step > currentStep` 或 `step === 'reveal'` 一律抛出 `DomainError('FORBIDDEN')`。
    - `getMaskRequest(step)`：结合 `stagePlan` 与 `hardcoreTransform` 生成图像遮罩请求。
- **Entity**：`DailyChallenge`（`dateKey`、`pokemonSlug`、`maskSeed`）
- **Domain Policies**：
  - `HintLadderPolicy`：声明式 6 级线索组装，调用 `LoreRedactor` 脱敏 Lv5/Lv6 文本，并在无剧场版覆盖记录时自动降级展示「初登场正作 + 特性 + 进化阶段」。
  - `DailySelectionPolicy`：按 `Asia/Shanghai` 自然日与 HMAC-SHA256 确定性抽题，自动规避近 30 天已出宝可梦。
  - `HardcoreTransformPolicy`：为硬核模式生成会话级确定的水平镜像或 90°/180°/270° 旋转变换。
- **Ports**：
  - `GameSessionRepository`
  - `DailyChallengeRepository`
  - `ImageMaskRendererPort`（渲染剪影 / 25% / 50% 单调渐进揭示 / 原图，并支持按素材失效缓存）
- **Use Cases**：
  - `StartSessionUseCase`（每日挑战按玩家幂等恢复）
  - `GetSessionUseCase`
  - `SubmitGuessUseCase`
  - `RequestHintUseCase`
  - `GetSessionImageUseCase`（签发 32 位十六进制不透明 HMAC `ETag`，彻底杜绝响应头泄露 `slug`）
  - `PinDailyChallengeUseCase`

### 2.4 Identity Context (`domain/identity` & `application/identity`)
负责 Discord OAuth2 登录、群昵称/群头像优先展示与管理员双重鉴权。

- **Aggregate Root**：`DiscordUser`
  - `getDisplayName()`：`guildNick ?? globalName ?? username`
  - `getDisplayAvatarUrl()`：`guildAvatarUrl ?? avatarUrl`
  - `updateFromDiscordProfile(...)`
- **Entity**：`AuthSession`（`isExpired(now)`）
- **Domain Service**：`AdminAccessPolicy`（判定 Discord Admin 白名单或恒定时间 `X-Admin-Api-Key`）
- **Ports**：`UserRepository`、`AuthSessionRepository`、`DiscordOAuthPort`
- **Use Cases**：`BeginDiscordAuthUseCase`（未配置密钥时优雅抛出 `UNAVAILABLE`）、`CompleteDiscordAuthUseCase`、`GetCurrentUserUseCase`、`LogoutUseCase`。

### 2.5 Ranking Context (`domain/ranking` & `application/ranking`)
负责玩家每日连胜、无尽连胜与历史得分统计，以及群内榜 / 全服榜查询。

- **Aggregate Root**：`PlayerStats`
  - `recordDailyOutcome(dateKey, won, score, now)`：严格校验连续自然日以计算 `dailyStreak` 与 `dailyMaxStreak`。
  - `recordEndlessOutcome(won, score, now)`：维护无尽模式连胜、最高连胜与累计/单局最高分。
- **Port**：`PlayerStatsRepository`
- **Use Cases**：`GetDailyLeaderboardUseCase`、`GetEndlessLeaderboardUseCase`、`GetPlayerStatsUseCase`。

---

## 3. Infrastructure、Interfaces 与 Composition Root

```text
apps/api/src/
├── domain/                   # 纯领域模型、策略与端口（零框架/IO 依赖）
│   ├── shared/
│   ├── catalog/
│   ├── game/
│   ├── identity/
│   └── ranking/
├── application/              # 用例编排（仅依赖 domain + @pokemon/shared）
│   ├── catalog/
│   ├── game/
│   ├── identity/
│   └── ranking/
├── infrastructure/           # 驱动适配器（Driven Adapters）
│   ├── config/env.ts         # Zod 环境校验（公开仓库零硬编码私有 ID）
│   ├── persistence/sqlite/   # Drizzle Schema（7 表）+ SQLite Repositories + 搜索索引内存缓存
│   ├── storage/              # LocalFsAssetStorage / S3 & HTTP 扩展点 / JsonMediaSeedSource
│   ├── imaging/              # SharpImageMaskRenderer（alpha>16 包围盒 + 单调 25%→50% + LRU/磁盘缓存）
│   ├── discord/              # DiscordOAuthAdapter
│   ├── pokeapi/              # PokeApiHttpAdapter + pinyin 计算
│   └── security/             # NodeCryptoSigner / SystemClock / RandomIdGenerator
├── interfaces/               # 驾驶适配器（Driving Adapters）
│   ├── http/                 # Hono App、DomainError 映射中间件、Auth/Admin 中间件、REST 路由
│   └── cli/                  # syncPokeApi.ts & importPack.ts
├── composition/
│   └── container.ts          # 依赖注入组合根
└── index.ts                  # Node HTTP 启动入口
```

---

## 4. 前端 Feature-Domain 架构 (`apps/web/src/`)

前端按与后端一致的四个业务域组织，并将纯领域计算逻辑与 React 视图解耦：

```text
apps/web/src/
├── domains/
│   ├── catalog/              # model/searchMatcher.ts（纯 TS）, api/, hooks/
│   ├── game/                 # model/stagePresentation.ts（纯 TS）, api/, hooks/, components/
│   ├── identity/             # model/trainerProfile.ts（纯 TS）, api/, hooks/, components/
│   └── ranking/              # api/, hooks/, components/
├── shared/
│   ├── theme/                # ThemeProvider（默认暖象牙浅色画册风 + 暗夜深色切换）
│   ├── http/                 # 类型安全 Zod Fetch 客户端 + X-Guest-Token
│   └── ui/                   # 公共画册风基础组件
└── pages/                    # DailyPage / EndlessPage / LeaderboardPage
```

---

## 5. 自动化架构边界守护（ESLint）

架构边界并非仅停留在文档，而是通过根目录 [eslint.config.mjs](../eslint.config.mjs) 的 `no-restricted-imports` 规则在每次 `pnpm run lint` 与 GitHub Actions CI 中强制拦截：

| 目标目录 | 禁止导入 | 目的 |
| :--- | :--- | :--- |
| `apps/api/src/domain/**/*.ts` | `hono`, `@hono/*`, `drizzle-orm`, `better-sqlite3`, `sharp`, `dotenv`, `node:fs*`, `node:http*`, 以及任何 `application/` / `infrastructure/` / `interfaces/` / `composition/` 相对路径 | 保证领域层 100% 纯净、零框架耦合、可无 IO 毫秒级单测 |
| `apps/api/src/application/**/*.ts` | `hono`, `@hono/*`, `drizzle-orm`, `better-sqlite3`, `sharp`, `dotenv`, `node:fs*`, 以及任何 `infrastructure/` / `interfaces/` / `composition/` 相对路径 | 强制所有用例通过领域端口协作，杜绝绕过仓储/适配器直接读写数据库或文件 |
| `apps/web/src/domains/*/model/**/*.ts` | `react`, `react-dom`, `@tanstack/react-query`, `lucide-react` | 保证前端领域模型（搜索匹配排序、阶段表现映射、训练家展示逻辑）框架无关且易测试 |
| 全仓库 `**/*.{ts,tsx}` | `@typescript-eslint/no-explicit-any: "error"` | 严格类型安全，零 `any` |

---

## 6. 核心防剧透不变式（Anti-Spoiler Invariants）

1. **阶段门禁**：进行中访问未解锁 `step > currentStep` 或 `step=reveal` 由 `GameSession.assertCanAccessImageStep` 统一拒绝（HTTP `403`）。
2. **不透明 ETag**：`GetSessionImageUseCase` 对图像缓存键做 `HMAC-SHA256` 截断摘要生成响应 `ETag`，响应头中永不出现目标宝可梦 `slug` 或素材文件名。
3. **响应字段裁剪**：进行中响应 JSON 绝不包含未解锁等级的线索键及 `answer` 字段。
4. **文本脱敏**：Lv5 图鉴背景故事与 Lv6 剧场版/进化/补充线索经 `LoreRedactor` 脱敏，自身简/繁/英文名及别名替换为 `███`；仅在结算揭晓后返回未脱敏完整档案。
5. **轻量搜索索引**：`GET /api/catalog/index` 仅返回 8 个搜索必需字段（不含属性、种族值、分类、背景故事与素材路径），并带内存强缓存与自动写失效。
