import { check } from "@cogs/connectors";

const scope = (codeForge) => "organisation:repository:v1:" + codeForge;

export function repositoryAccess({ db, secrets }, providers, repositoryFor) {
  async function accounts() {
    const rows = await db.repositoryAccounts();
    return Object.entries(providers).map(
      ([codeForge, { configured, installUrl }]) => {
        const row = rows.find((row) => row.provider === codeForge);
        const account =
          row && secrets.open(scope(codeForge), row.credentials).account;
        return { codeForge, configured, installUrl, account };
      },
    );
  }
  async function connect(pending, code, active) {
    const { codeForge } = pending;
    const provider = providers[codeForge];
    await db.updateRepositoryAccount(codeForge, async () => {
      const tokens = await provider.connect(pending, code);
      check(active(), "Authorization expired. Connect again.", 409);
      return secrets.seal(scope(codeForge), tokens);
    });
  }
  async function disconnect(codeForge) {
    const provider = providers[codeForge];
    let revoked = false;
    await db.updateRepositoryAccount(codeForge, async (blob) => {
      if (blob) {
        const tokens = secrets.open(scope(codeForge), blob);
        if (provider.configured && provider.clientId === tokens.clientId) {
          try {
            await provider.revoke(tokens.access);
            revoked = true;
          } catch {
            // A provider outage must not prevent removal of local credentials.
          }
        }
      }
      return null;
    });
    return { revoked };
  }
  async function token(codeForge) {
    const provider = providers[codeForge];
    let access;
    await db.updateRepositoryAccount(codeForge, async (blob) => {
      check(
        provider.configured && blob,
        "Connect the code host account first.",
        409,
      );
      let tokens = secrets.open(scope(codeForge), blob);
      check(
        provider.clientId === tokens.clientId,
        "Code host configuration changed. Reconnect your account.",
        409,
      );
      if (tokens.expires <= Date.now() + 60000) {
        tokens = await provider.refresh(tokens);
        blob = secrets.seal(scope(codeForge), tokens);
      }
      access = tokens.access;
      return blob;
    });
    return access;
  }
  async function list(input) {
    const { codeForge, cursor } = input;
    return providers[codeForge].list(await token(codeForge), cursor);
  }
  async function verify(repository, testPublic = false) {
    const adapter = repositoryFor(repository);
    if (!repository.repositoryId)
      return testPublic ? adapter.test() : undefined;
    const { codeForge } = repository;
    return providers[codeForge].test(await token(codeForge), repository);
  }
  return { accounts, connect, disconnect, list, verify };
}
