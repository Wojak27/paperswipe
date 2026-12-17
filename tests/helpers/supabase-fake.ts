import { vi } from 'vitest';

/**
 * A small in-memory stand-in for the Supabase client's query builder.
 *
 * Each query is recorded as an `Op` and answered by the handler registered for
 * its table. Handlers see the whole operation (action, values, filters), so a
 * test can both script responses and assert on exactly what was sent.
 */
export interface Op {
  table: string;
  action: 'select' | 'insert' | 'update' | 'upsert' | 'delete';
  values?: any;
  columns?: string;
  /** Filter calls in order, e.g. ['eq', 'user_id', 'u1']. */
  filters: any[][];
  single: boolean;
}

export type Result = { data?: any; error?: any; count?: number | null };
export type TableHandler = (op: Op) => Result | Promise<Result>;

const FILTERS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is', 'like', 'ilike', 'or', 'not', 'match',
  'contains', 'order', 'limit', 'range', 'filter', 'textSearch', 'overlaps'];

export function createSupabaseFake(
  tables: Record<string, TableHandler> = {},
  options: {
    user?: { id: string; email?: string } | null;
    rpc?: (name: string, args: any) => Result | Promise<Result>;
  } = {},
) {
  const ops: Op[] = [];
  const rpcCalls: Array<{ name: string; args: any }> = [];
  const storageCalls: Array<{ bucket: string; method: string; args: any[] }> = [];

  const run = async (op: Op): Promise<Result> => {
    ops.push(op);
    const handler = tables[op.table];
    const result = handler ? await handler(op) : { data: op.single ? null : [], error: null };
    return { data: null, error: null, ...result };
  };

  const builder = (table: string) => {
    const op: Op = { table, action: 'select', filters: [], single: false };
    const api: any = {
      select(columns?: string) {
        // insert(...).select() keeps the insert action; a bare select() is a read.
        op.columns = columns;
        return api;
      },
      insert(values: any) { op.action = 'insert'; op.values = values; return api; },
      update(values: any) { op.action = 'update'; op.values = values; return api; },
      upsert(values: any) { op.action = 'upsert'; op.values = values; return api; },
      delete() { op.action = 'delete'; return api; },
      single() { op.single = true; return api; },
      maybeSingle() { op.single = true; return api; },
      then(resolve: (r: Result) => any, reject?: (e: any) => any) {
        return run(op).then(resolve, reject);
      },
    };
    for (const name of FILTERS) {
      api[name] = (...args: any[]) => { op.filters.push([name, ...args]); return api; };
    }
    return api;
  };

  const client = {
    from: vi.fn((table: string) => builder(table)),
    rpc: vi.fn(async (name: string, args: any) => {
      rpcCalls.push({ name, args });
      return { data: null, error: null, ...(options.rpc ? await options.rpc(name, args) : {}) };
    }),
    auth: {
      getUser: vi.fn(async () => ({ data: { user: options.user ?? null }, error: null })),
      admin: { listUsers: vi.fn() },
    },
    storage: {
      from: (bucket: string) =>
        new Proxy({}, {
          get: (_t, method: string) => async (...args: any[]) => {
            storageCalls.push({ bucket, method, args });
            return { data: null, error: null };
          },
        }),
    },
  };

  return {
    client: client as any,
    ops,
    rpcCalls,
    storageCalls,
    /** Ops for one table, optionally one action. */
    opsFor: (table: string, action?: Op['action']) =>
      ops.filter((o) => o.table === table && (!action || o.action === action)),
  };
}

/** Value of the `.eq(column, value)` filter on an op, if any. */
export const eqFilter = (op: Op, column: string) =>
  op.filters.find((f) => f[0] === 'eq' && f[1] === column)?.[2];
