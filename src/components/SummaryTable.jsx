export default function SummaryTable({ title, rows, periodLabel = 'Period' }) {
  return (
    <section className="app-surface p-3 p-md-4">
      <h2 className="h5 mb-3">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-secondary mb-0">No attendance records exist for this period yet.</p>
      ) : (
        <div className="table-responsive">
          <table className="table table-striped align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">{periodLabel}</th>
                <th scope="col" className="text-end">Present</th>
                <th scope="col" className="text-end">Absent</th>
                <th scope="col" className="text-end">Late</th>
                <th scope="col" className="text-end">Excused</th>
                <th scope="col" className="text-end">Rate (%)</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((row) => (
                <tr key={row.period}>
                  <td>{row.period}</td>
                  <td className="text-end">{row.present}</td>
                  <td className="text-end">{row.absent}</td>
                  <td className="text-end">{row.late}</td>
                  <td className="text-end">{row.excused}</td>
                  <td className="text-end fw-semibold">
                    {row.rate === null ? 'N/A' : `${row.rate}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
