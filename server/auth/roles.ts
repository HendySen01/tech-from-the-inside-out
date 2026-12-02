import { eq } from 'drizzle-orm'
import { workspaceRoles } from '../db/studio-schema.ts'
import type { TransactionalDatabase } from '../db/transactional.ts'

export async function canAuthor(db: TransactionalDatabase, userId: string) {
  const [membership] = await db
    .select({ role: workspaceRoles.role })
    .from(workspaceRoles)
    .where(eq(workspaceRoles.userId, userId))
  return membership?.role === 'author' || membership?.role === 'admin'
}
