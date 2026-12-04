/** Keep the preview credential out of child processes. */
export function takePreviewSettings(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const settings = {
    CLASH_NEO_PREVIEW_PIPE: env.CLASH_NEO_PREVIEW_PIPE,
    CLASH_NEO_PREVIEW_TOKEN: env.CLASH_NEO_PREVIEW_TOKEN
  }
  delete env.CLASH_NEO_PREVIEW_PIPE
  delete env.CLASH_NEO_PREVIEW_TOKEN
  return settings
}

export const previewSettings = takePreviewSettings(process.env)
