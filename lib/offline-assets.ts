export const OFFLINE_BUILD_ID = process.env.NEXT_PUBLIC_ENGINE_SIM_BUILD_ID;

export function offlineAssetUrl(path: string): string {
  return OFFLINE_BUILD_ID ? `/_next/static/engine-sim-offline/${OFFLINE_BUILD_ID}${path}` : path;
}
