import { useCallback, useEffect, useState } from 'react';
import DataStateView from '../components/DataStateView';
import SummaryTable from '../components/SummaryTable';
import { fetchStudentPortalData } from '../data/portalData';

export default function StudentSummariesPage({ session }) {
  const studentId = session?.roleEntity?.student_id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError('');
    try {
      const result = await fetchStudentPortalData(studentId);
      setData(result);
    } catch (err) {
      setError(err.message || 'Could not load attendance summaries.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Attendance Summaries</h1>
        <p className="text-secondary mb-0">Daily, weekly, and monthly counts with your attendance rate.</p>
      </div>

      <DataStateView
        loading={loading}
        loadingText="Calculating attendance summaries..."
        error={error}
        onRetry={loadData}
        empty={!data || data.records.length === 0}
        emptyTitle="No attendance summaries yet"
        emptyDetail="Summaries appear once teachers record attendance for your classes."
      >
        {data && (
          <div className="d-grid gap-4">
            <SummaryTable title="Monthly Summary" rows={data.monthlySummaries} periodLabel="Month" />
            <SummaryTable title="Weekly Summary" rows={data.weeklySummaries} periodLabel="Week" />
            <SummaryTable title="Daily Summary" rows={data.dailySummaries} periodLabel="Date" />
          </div>
        )}
      </DataStateView>
    </div>
  );
}
