export interface Config {
  port: number;
  /** Base address of the Game API including the version. */
  hubUrl: string;
  instanceToken: string;
  publicOrigin: string;
  returnUrl: string;
}

export function readConfig(env: NodeJS.ProcessEnv): Config {
  function required(name: string): string {
    const value = env[name];
    if (!value) throw new Error(`The environment variable ${name} is missing`);
    return value;
  }
  return {
    port: Number(required("PORT")),
    hubUrl: required("GAMEHUB_API_URL"),
    instanceToken: required("GAMEHUB_INSTANCE_TOKEN"),
    publicOrigin: new URL(required("GAMEHUB_PUBLIC_URL")).origin,
    returnUrl: required("GAMEHUB_RETURN_URL"),
  };
}
