import { sortRows, type TableSort } from './table-sort';

export interface TableQuery {
  searchType: string;
  text: string;
  filters: Record<string, string>;
  cursor: string | null;
  /** Requested order; set only when the table runs with `serverSort`, otherwise null. */
  sort: TableSort | null;
}

export interface QueryState {
  searchType: string;
  searchTypes: { code: string }[];
  text: string;
  filters: Record<string, string>;
  cursor: string | null;
  sort: TableSort | null;
  serverSort: boolean;
}

/** The query sent to the table source for the current search, filters, page and order. */
export function buildQuery(state: QueryState): TableQuery {
  return {
    searchType: state.searchType || (state.searchTypes[0]?.code ?? ''),
    text: state.text,
    filters: state.filters,
    cursor: state.cursor,
    sort: state.serverSort ? state.sort : null,
  };
}

/** Rows in display order: the server's order when it sorts, else sorted in the browser. */
export function viewOrder<T extends object>(
  rows: T[],
  sort: TableSort | null,
  serverSort: boolean,
): T[] {
  return serverSort ? rows : sortRows(rows, sort);
}
