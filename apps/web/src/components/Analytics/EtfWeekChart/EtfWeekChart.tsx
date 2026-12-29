import type { EtfWeekChartModel } from '@/lib/market/etfWeekChart';
import styles from './EtfWeekChart.module.css';

/**
 * Last week's money in and out of the big Bitcoin funds, one bar per trading day (plan MP-12).
 *
 * A real table, not a picture: the day and the amount are its cells, and the bar is drawn beside
 * the amount for the eye only. Side, sign and words carry the direction, never a colour, so
 * neither direction looks like good or bad news. Rendered on the server; it takes finished text.
 */
export function EtfWeekChart({ chart }: { chart: EtfWeekChartModel }) {
  const { labels } = chart;
  return (
    <div className={styles.chart} data-market-etf-week>
      <table className={styles.table}>
        <caption className={styles.caption}>
          <span className={styles.title}>{chart.title}</span>
          {chart.total}
        </caption>
        <thead>
          <tr>
            <th scope="col" className={styles.head}>
              {labels.day}
            </th>
            <th scope="col" className={styles.head}>
              {labels.difference}
              <span className={styles.sides} aria-hidden="true">
                <span>{labels.moreOut}</span>
                <span>{labels.moreIn}</span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((row) => (
            <tr key={row.session}>
              <th scope="row" className={styles.day}>
                <time dateTime={row.session}>{row.day}</time>
              </th>
              <td className={styles.cell}>
                <span className={styles.line}>
                  <span className={styles.track} aria-hidden="true">
                    <span className={styles.half} data-side="out">
                      {row.direction === 'out' ? (
                        <span className={styles.bar} style={{ width: `${row.width}%` }} />
                      ) : null}
                    </span>
                    <span className={styles.half} data-side="in">
                      {row.direction === 'in' ? (
                        <span className={styles.bar} style={{ width: `${row.width}%` }} />
                      ) : null}
                    </span>
                  </span>
                  <span className={styles.amount}>
                    {row.direction ? (
                      <span className="sr-only">
                        {`${row.direction === 'out' ? labels.moreOut : labels.moreIn}: `}
                      </span>
                    ) : null}
                    {row.amount}
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {chart.shortWeek ? <p className={styles.note}>{chart.shortWeek}</p> : null}
      <p className={styles.note}>{chart.source}</p>
    </div>
  );
}
