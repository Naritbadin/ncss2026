export const VPS_UPLOAD_ROOT = "/opt/ncss2026/shared/uploads";
export const LOCAL_UPLOAD_ROOT = ".local/uploads";

export function defaultUploadRoot(
  nodeEnv = process.env.NODE_ENV,
  platform: NodeJS.Platform = process.platform,
) {
  return nodeEnv === "production" && platform !== "win32"
    ? VPS_UPLOAD_ROOT
    : LOCAL_UPLOAD_ROOT;
}
