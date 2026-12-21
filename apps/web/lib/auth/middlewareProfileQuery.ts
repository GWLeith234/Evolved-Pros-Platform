import {
  MIDDLEWARE_PROFILE_COLUMNS,
  type MiddlewareProfile,
  type MiddlewareProfileLookup,
  type MiddlewareUsers,
} from '@/lib/auth/middlewareProfile'

type QueryResult = { data: MiddlewareProfile | null; error: unknown }

type UsersClient = {
  from(table: string): {
    select(columns: string): {
      eq(column: string, value: string): {
        maybeSingle(): PromiseLike<QueryResult>
      }
    }
  }
}

function asLookup(result: QueryResult): MiddlewareProfileLookup {
  return { data: result.data ?? null, error: result.error }
}

/** Service-role reads for the middleware gates. */
export function middlewareUsers(admin: unknown): MiddlewareUsers {
  const client = admin as UsersClient
  const lookup = async (column: 'id' | 'email', value: string) =>
    asLookup(await client.from('users').select(MIDDLEWARE_PROFILE_COLUMNS).eq(column, value).maybeSingle())
  return {
    findById(id) {
      return lookup('id', id)
    },
    findByEmail(email) {
      return lookup('email', email)
    },
  }
}
