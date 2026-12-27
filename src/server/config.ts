export interface Config {
  port: number;
  /** Base address of the Game API including the version. */
  hubUrl: string;
  instanceToken: string;
  publicOrigin: string;
  returnUrl: string;
  /**
   * How much faster the game runs wherever nobody has to think. Always 1, only
   * tests of whole sessions ask for more with `TEST_PACE`.
   */
  pace: number;
}

/** Beyond that, a single tick of the server would skip whole phases. */
const fastestPace = 20;

export function readConfig(env: NodeJS.ProcessEnv): Config {
  function required(name: string): string {
    const value = env[name];
    if (!value) throw new Error(`The environment variable ${name} is missing`);
    return value;
  }
  const pace = Number(env["TEST_PACE"] ?? 1);
  if (!(pace >= 1 && pace <= fastestPace)) {
    throw new Error(`TEST_PACE must be a number from 1 to ${fastestPace}`);
  }
  return {
    port: Number(required("PORT")),
    hubUrl: required("GAMEHUB_API_URL"),
    instanceToken: required("GAMEHUB_INSTANCE_TOKEN"),
    publicOrigin: new URL(required("GAMEHUB_PUBLIC_URL")).origin,
    returnUrl: required("GAMEHUB_RETURN_URL"),
    pace,
  };
}
