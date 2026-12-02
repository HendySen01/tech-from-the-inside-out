export const passwordLimits = { min: 12, max: 128 }

export type WorkspaceUser = {
  id: string
  name: string
  canAuthor?: boolean
}
