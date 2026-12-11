import type { AuthSessionRepository } from '../../domain/identity/ports.js';
import type { HmacSignerPort } from '../../domain/shared/ports.js';

export interface LogoutUseCaseDeps {
  readonly authSessions: AuthSessionRepository;
  readonly signer: HmacSignerPort;
  readonly sessionSecret: string;
}

export class LogoutUseCase {
  constructor(private readonly deps: LogoutUseCaseDeps) {}

  async execute(sessionToken: string | null | undefined): Promise<void> {
    if (!sessionToken || sessionToken.trim().length === 0) {
      return;
    }
    const hashedId = this.deps.signer.hmacSha256Hex(this.deps.sessionSecret, sessionToken);
    await this.deps.authSessions.deleteById(hashedId);
  }
}
