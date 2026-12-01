export const identityQuery = `
  select current_setting('neon.branch_id', true) as branch_id,
         current_setting('neon.endpoint_id', true) as endpoint_id,
         current_setting('transaction_read_only') as read_only
`

export class WrongDatabaseTarget extends Error {}

export function assertDevelopment(
  row:
    | { branch_id?: unknown; endpoint_id?: unknown; read_only?: unknown }
    | undefined,
  branchId: string,
  connectionString: string,
  write = false,
) {
  const host = new URL(connectionString).hostname
  const endpointId = host.split('.')[0].replace(/-pooler$/, '')
  if (
    row?.branch_id !== branchId ||
    row.endpoint_id !== endpointId ||
    (write && row.read_only !== 'off')
  ) {
    throw new WrongDatabaseTarget(
      'Neon server identity does not match the development target.',
    )
  }
}
