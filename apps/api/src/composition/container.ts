import path from 'node:path';
import {
  BatchUpsertOverridesUseCase,
  BeginDiscordAuthUseCase,
  CompleteDiscordAuthUseCase,
  GetCatalogSearchIndexUseCase,
  GetCurrentUserUseCase,
  GetDailyLeaderboardUseCase,
  GetEndlessLeaderboardUseCase,
  GetPlayerStatsUseCase,
  GetPokemonAdminDetailUseCase,
  GetSessionImageUseCase,
  GetSessionUseCase,
  ImportPackUseCase,
  LogoutUseCase,
  PinDailyChallengeUseCase,
  RequestHintUseCase,
  ResetPokemonOverrideUseCase,
  StartSessionUseCase,
  SubmitGuessUseCase,
  SyncPokeApiUseCase,
  UpdatePokemonOverrideUseCase,
  UploadPokemonAssetUseCase,
} from '../application/index.js';
import type {
  AssetStoragePort,
  ImageValidatorPort,
  MediaSeedSourcePort,
  PackSourcePort,
  PokeApiSourcePort,
  PokemonCatalogRepository,
} from '../domain/catalog/ports.js';
import type {
  DailyChallengeRepository,
  GameSessionRepository,
  ImageMaskRendererPort,
} from '../domain/game/ports.js';
import { AdminAccessPolicy } from '../domain/identity/AdminAccessPolicy.js';
import type {
  AuthSessionRepository,
  DiscordOAuthPort,
  UserRepository,
} from '../domain/identity/ports.js';
import type { PlayerStatsRepository } from '../domain/ranking/ports.js';
import type { ClockPort, HmacSignerPort, IdGeneratorPort } from '../domain/shared/ports.js';
import { loadEnv, type EnvConfig } from '../infrastructure/config/env.js';
import { DiscordOAuthAdapter } from '../infrastructure/discord/index.js';
import { SharpImageMaskRenderer, SharpImageValidator } from '../infrastructure/imaging/index.js';
import {
  initDatabase,
  SqliteAuthSessionRepository,
  SqliteCatalogRepository,
  SqliteDailyChallengeRepository,
  SqliteGameSessionRepository,
  SqlitePlayerStatsRepository,
  SqliteUserRepository,
  type DatabaseContext,
} from '../infrastructure/persistence/sqlite/index.js';
import { PokeApiHttpAdapter } from '../infrastructure/pokeapi/index.js';
import {
  NodeCryptoSigner,
  RandomIdGenerator,
  SystemClock,
} from '../infrastructure/security/index.js';
import {
  createAssetStorage,
  FsPackSource,
  JsonMediaSeedSource,
} from '../infrastructure/storage/index.js';

export interface CreateContainerOptions {
  readonly env?: EnvConfig;
  readonly dbCtx?: DatabaseContext;
  readonly assets?: AssetStoragePort;
  readonly catalogRepo?: PokemonCatalogRepository;
  readonly maskRenderer?: ImageMaskRendererPort;
  readonly imageValidator?: ImageValidatorPort;
  readonly mediaSeedSource?: MediaSeedSourcePort;
  readonly packSource?: PackSourcePort;
  readonly pokeApiSource?: PokeApiSourcePort;
  readonly discordOAuth?: DiscordOAuthPort;
  readonly clock?: ClockPort;
  readonly idGen?: IdGeneratorPort;
  readonly signer?: HmacSignerPort;
  readonly fetchImpl?: typeof fetch;
}

export interface AppUseCases {
  readonly catalog: {
    readonly getSearchIndex: GetCatalogSearchIndexUseCase;
    readonly getAdminDetail: GetPokemonAdminDetailUseCase;
    readonly updateOverride: UpdatePokemonOverrideUseCase;
    readonly batchUpsertOverrides: BatchUpsertOverridesUseCase;
    readonly uploadAsset: UploadPokemonAssetUseCase;
    readonly resetOverride: ResetPokemonOverrideUseCase;
    readonly importPack: ImportPackUseCase;
    readonly syncPokeApi: SyncPokeApiUseCase;
  };
  readonly game: {
    readonly startSession: StartSessionUseCase;
    readonly getSession: GetSessionUseCase;
    readonly submitGuess: SubmitGuessUseCase;
    readonly requestHint: RequestHintUseCase;
    readonly getSessionImage: GetSessionImageUseCase;
    readonly pinDailyChallenge: PinDailyChallengeUseCase;
  };
  readonly identity: {
    readonly beginDiscordAuth: BeginDiscordAuthUseCase;
    readonly completeDiscordAuth: CompleteDiscordAuthUseCase;
    readonly getCurrentUser: GetCurrentUserUseCase;
    readonly logout: LogoutUseCase;
  };
  readonly ranking: {
    readonly getDailyLeaderboard: GetDailyLeaderboardUseCase;
    readonly getEndlessLeaderboard: GetEndlessLeaderboardUseCase;
    readonly getPlayerStats: GetPlayerStatsUseCase;
  };
}

export interface AppContainer {
  readonly env: EnvConfig;
  readonly dbCtx: DatabaseContext;
  readonly clock: ClockPort;
  readonly idGen: IdGeneratorPort;
  readonly signer: HmacSignerPort;
  readonly adminPolicy: AdminAccessPolicy;
  readonly repositories: {
    readonly catalog: PokemonCatalogRepository;
    readonly sessions: GameSessionRepository;
    readonly dailyChallenges: DailyChallengeRepository;
    readonly users: UserRepository;
    readonly authSessions: AuthSessionRepository;
    readonly playerStats: PlayerStatsRepository;
  };
  readonly adapters: {
    readonly assets: AssetStoragePort;
    readonly maskRenderer: ImageMaskRendererPort;
    readonly imageValidator: ImageValidatorPort;
    readonly discordOAuth: DiscordOAuthPort;
    readonly mediaSeedSource: MediaSeedSourcePort;
    readonly packSource: PackSourcePort;
    readonly pokeApiSource: PokeApiSourcePort;
  };
  readonly useCases: AppUseCases;
  close(): void;
}

export function createContainer(options: CreateContainerOptions = {}): AppContainer {
  const env = options.env ?? loadEnv();
  const ownsDb = options.dbCtx === undefined;
  const dbCtx = options.dbCtx ?? initDatabase(env.dbPath);

  const clock = options.clock ?? new SystemClock();
  const idGen = options.idGen ?? new RandomIdGenerator();
  const signer = options.signer ?? new NodeCryptoSigner();

  const assets =
    options.assets ??
    createAssetStorage({
      provider: env.assetProvider,
      assetsDir: env.assetsDir,
      s3Bucket: env.assetS3Bucket,
      s3Region: env.assetS3Region,
      s3Endpoint: env.assetS3Endpoint,
      httpBaseUrl: env.assetHttpBaseUrl,
    });

  const maskRenderer =
    options.maskRenderer ??
    new SharpImageMaskRenderer({
      cacheDir: path.join(env.assetsDir, 'cache'),
    });

  const imageValidator = options.imageValidator ?? new SharpImageValidator();
  const mediaSeedSource = options.mediaSeedSource ?? new JsonMediaSeedSource(env.mediaSeedPath);
  const packSource = options.packSource ?? new FsPackSource();
  const pokeApiSource = options.pokeApiSource ?? new PokeApiHttpAdapter({ fetchImpl: options.fetchImpl });

  const discordOAuth =
    options.discordOAuth ??
    new DiscordOAuthAdapter({
      clientId: env.discordClientId,
      clientSecret: env.discordClientSecret,
      guildId: env.discordGuildId,
      redirectUri: env.discordRedirectUri,
      fetchImpl: options.fetchImpl,
    });

  const catalog = options.catalogRepo ?? new SqliteCatalogRepository(dbCtx.db, dbCtx.sqlite);
  const sessions = new SqliteGameSessionRepository(dbCtx.db);
  const dailyChallenges = new SqliteDailyChallengeRepository(dbCtx.db);
  const users = new SqliteUserRepository(dbCtx.db);
  const authSessions = new SqliteAuthSessionRepository(dbCtx.db);
  const playerStats = new SqlitePlayerStatsRepository(dbCtx.db);

  const adminPolicy = new AdminAccessPolicy({
    adminDiscordUserIds: env.adminDiscordUserIds,
    adminApiKey: env.adminApiKey,
    signer,
  });

  const useCases: AppUseCases = {
    catalog: {
      getSearchIndex: new GetCatalogSearchIndexUseCase(catalog),
      getAdminDetail: new GetPokemonAdminDetailUseCase(catalog),
      updateOverride: new UpdatePokemonOverrideUseCase(catalog, maskRenderer),
      batchUpsertOverrides: new BatchUpsertOverridesUseCase(catalog, maskRenderer),
      uploadAsset: new UploadPokemonAssetUseCase({
        catalog,
        assets,
        imageValidator,
        maskRenderer,
        signer,
      }),
      resetOverride: new ResetPokemonOverrideUseCase(catalog, maskRenderer),
      importPack: new ImportPackUseCase({
        catalog,
        assets,
        packSource,
        imageValidator,
        signer,
        maskRenderer,
      }),
      syncPokeApi: new SyncPokeApiUseCase({
        catalog,
        assets,
        pokeApiSource,
        mediaSeedSource,
      }),
    },
    game: {
      startSession: new StartSessionUseCase({
        catalog,
        sessions,
        dailyChallenges,
        playerStats,
        clock,
        idGen,
        signer,
        dailySecret: env.dailySecret,
      }),
      getSession: new GetSessionUseCase({
        catalog,
        sessions,
        playerStats,
        signer,
      }),
      submitGuess: new SubmitGuessUseCase({
        catalog,
        sessions,
        playerStats,
        clock,
        signer,
      }),
      requestHint: new RequestHintUseCase({
        catalog,
        sessions,
        playerStats,
        clock,
        signer,
      }),
      getSessionImage: new GetSessionImageUseCase({
        sessions,
        catalog,
        assets,
        maskRenderer,
        signer,
        sessionSecret: env.sessionSecret,
      }),
      pinDailyChallenge: new PinDailyChallengeUseCase({
        catalog,
        dailyChallenges,
        clock,
        signer,
        dailySecret: env.dailySecret,
      }),
    },
    identity: {
      beginDiscordAuth: new BeginDiscordAuthUseCase(discordOAuth, idGen),
      completeDiscordAuth: new CompleteDiscordAuthUseCase({
        discordOAuth,
        users,
        authSessions,
        playerStats,
        adminPolicy,
        clock,
        idGen,
        signer,
        sessionSecret: env.sessionSecret,
      }),
      getCurrentUser: new GetCurrentUserUseCase({
        authSessions,
        discordOAuth,
        adminPolicy,
        clock,
        signer,
        sessionSecret: env.sessionSecret,
      }),
      logout: new LogoutUseCase({
        authSessions,
        signer,
        sessionSecret: env.sessionSecret,
      }),
    },
    ranking: {
      getDailyLeaderboard: new GetDailyLeaderboardUseCase(sessions, clock),
      getEndlessLeaderboard: new GetEndlessLeaderboardUseCase(playerStats),
      getPlayerStats: new GetPlayerStatsUseCase(playerStats, sessions, clock),
    },
  };

  return {
    env,
    dbCtx,
    clock,
    idGen,
    signer,
    adminPolicy,
    repositories: {
      catalog,
      sessions,
      dailyChallenges,
      users,
      authSessions,
      playerStats,
    },
    adapters: {
      assets,
      maskRenderer,
      imageValidator,
      discordOAuth,
      mediaSeedSource,
      packSource,
      pokeApiSource,
    },
    useCases,
    close: () => {
      if (ownsDb) {
        dbCtx.close();
      }
    },
  };
}
