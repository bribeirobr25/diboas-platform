/**
 * RATE_HISTORY · Practice's own copy of the past rates of Sky, Aave and Compound (`5.1135`).
 *
 * One row per rate, UTC day and source; both sources side by side. The rules live in the
 * statements, so a repeated, late or overlapping run cannot damage a stored day:
 * - a row read AFTER its day ended is final and is never replaced;
 * - an older reading never replaces a newer one;
 * - an aggregator value that arrives more than 48 hours after its day ended is not added or
 *   changed when a contract row exists: a finished day keeps the source it was served from.
 *
 * The table is created by the private migration `007_rate_history.sql`. Nothing in the app reads
 * the rates yet (release 2). Methods throw; the caller decides what a failure means.
 */
import type { SqlExecutor } from '@diboas/banking';
import type { ContractLeg } from '@diboas/defi';

export type RateHistorySource = 'defillama' | 'arbitrum';

export interface StoredRate {
  readonly protocolId: ContractLeg;
  /** `YYYY-MM-DD`, UTC. */
  readonly day: string;
  readonly source: RateHistorySource;
  /** The aggregator's total rate; `null` for a contract, which knows only its base rate. */
  readonly totalPercent: number | null;
  readonly basePercent: number | null;
  /** When it was read, ISO; never later than the value. Decides whether the row is final. */
  readonly readAt: string;
}

/** The longest past the app can ask for is 730 days; one more is the day before them. */
export const RATE_HISTORY_DAYS = 731;
/** A final day whose source now says something else by more than this is worth a log line. */
const NOTABLE_DIFFERENCE_POINTS = 0.01;

/** The rows as one JSON parameter: one statement, however many days. */
const asJson = (rows: readonly StoredRate[]): string =>
  JSON.stringify(
    rows.map((r) => ({
      protocol_id: r.protocolId,
      day: r.day,
      source: r.source,
      total: r.totalPercent,
      base: r.basePercent,
      read_at: r.readAt,
    }))
  );

export class RateHistoryStore {
  constructor(private readonly sql: SqlExecutor) {}

  /** Add new days and update unfinished ones. At most one row per rate, day and source. */
  async save(rows: readonly StoredRate[]): Promise<number> {
    if (rows.length === 0) return 0;
    const written = await this.sql`
      INSERT INTO rate_history (protocol_id, day, source, total_percent, base_percent, read_at)
      SELECT v.protocol_id, v.day, v.source, v.total, v.base, v.read_at
      FROM jsonb_to_recordset(${asJson(rows)}::jsonb)
        AS v(protocol_id text, day date, source text, total numeric, base numeric, read_at timestamptz)
      WHERE v.source <> 'defillama'
        OR v.read_at < (v.day + 3)::timestamp AT TIME ZONE 'UTC'
        OR NOT EXISTS (
          SELECT 1 FROM rate_history c
          WHERE c.protocol_id = v.protocol_id AND c.day = v.day AND c.source = 'arbitrum'
        )
      ORDER BY v.protocol_id, v.day, v.source -- one lock order: two runs at once cannot deadlock
      ON CONFLICT (protocol_id, day, source) DO UPDATE
      SET total_percent = EXCLUDED.total_percent,
          base_percent = EXCLUDED.base_percent,
          read_at = EXCLUDED.read_at
      WHERE rate_history.read_at < (rate_history.day + 1)::timestamp AT TIME ZONE 'UTC'
        AND EXCLUDED.read_at > rate_history.read_at
      RETURNING protocol_id`;
    return written.length;
  }

  /** How many final days their source now reports differently. They are kept as they were. */
  async countChangedAfterFinal(rows: readonly StoredRate[]): Promise<number> {
    if (rows.length === 0) return 0;
    const [row] = await this.sql`
      SELECT count(*)::int AS changed
      FROM jsonb_to_recordset(${asJson(rows)}::jsonb)
        AS v(protocol_id text, day date, source text, total numeric, base numeric, read_at timestamptz)
      JOIN rate_history s USING (protocol_id, day, source)
      WHERE s.read_at >= (s.day + 1)::timestamp AT TIME ZONE 'UTC'
        AND (abs(s.total_percent - v.total) > ${NOTABLE_DIFFERENCE_POINTS}::numeric
          OR abs(s.base_percent - v.base) > ${NOTABLE_DIFFERENCE_POINTS}::numeric
          OR (s.base_percent IS NULL) <> (v.base IS NULL))`;
    return Number(row?.changed ?? 0);
  }

  /** Keep the newest 731 days of each rate. Counted from its newest day, never from the clock. */
  async removeOld(): Promise<number> {
    const removed = await this.sql`
      DELETE FROM rate_history r
      USING (SELECT protocol_id, max(day) AS newest FROM rate_history GROUP BY protocol_id) n
      WHERE r.protocol_id = n.protocol_id AND r.day <= n.newest - ${RATE_HISTORY_DAYS}::int
      RETURNING r.protocol_id`;
    return removed.length;
  }

  /** The newest stored day per rate and source: dates only, never a rate. */
  async newestDays(): Promise<{ protocolId: string; source: string; day: string }[]> {
    const rows = await this.sql`
      SELECT protocol_id, source, max(day)::text AS day
      FROM rate_history GROUP BY protocol_id, source ORDER BY protocol_id, source`;
    return rows.map((r) => ({
      protocolId: String(r.protocol_id),
      source: String(r.source),
      day: String(r.day),
    }));
  }
}
