import { InputValidationError, readArray, readChoice, readInteger, readStrictObject, readString } from '@/libraries/utils/input-validation';

export type PaidAccount = {
  id: number;
  userId: string;
  name: string | null;
  email: string;
  stripeCustomer?: { customerId: string | null };
};
export type AccountSelection = Pick<PaidAccount, 'id' | 'userId'>;

export function parseBillingList(value: unknown) {
  const fields = readStrictObject(value, ['search', 'sort', 'direction', 'page', 'size']);
  const size = readChoice(fields.size ?? '25', ['10', '25', '50'] as const);
  return {
    search: readString(fields.search ?? '', 0, 100, true),
    sort: readChoice(fields.sort ?? 'id', ['id', 'name', 'email'] as const),
    direction: readChoice(fields.direction ?? 'asc', ['asc', 'desc'] as const),
    page: readInteger(Number(readString(fields.page ?? '1', 1, 8)), 1, 1000000),
    size: Number(size),
  };
}
export type BillingListQuery = ReturnType<typeof parseBillingList>;

export function billingSelection(value: unknown): AccountSelection[] {
  const rows = readArray(value, 50).map(row => {
    const item = readStrictObject(row, ['id', 'userId']);
    return {
      id: readInteger(item.id, 1, 2147483647),
      userId: readString(item.userId, 1, 256),
    };
  });
  if (!rows.length || new Set(rows.map(row => row.id)).size !== rows.length) throw new InputValidationError();
  return rows;
}
