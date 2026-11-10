import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getDistrictSchedules } from '@/lib/api';

type SchedulesPageProps = {
  params: Promise<{ id: string }>;
};

const manilaDateTime = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
});

async function ScheduleList({ params }: SchedulesPageProps) {
  const { id } = await params;
  const districtId = Number(id);

  if (!/^[1-9]\d*$/.test(id) || districtId > 2_147_483_647) {
    notFound();
  }

  const schedules = await getDistrictSchedules(districtId);

  if (schedules === null) {
    notFound();
  }

  if (schedules.length === 0) {
    return <p>No published feast schedules for this district yet.</p>;
  }

  return (
    <ul className="space-y-4">
      {schedules.map((schedule) => (
        <li key={schedule.eventId} className="rounded-lg border p-4">
          <h2 className="text-lg font-semibold">{schedule.title}</h2>
          {schedule.venue && <p>Venue: {schedule.venue}</p>}
          {schedule.startsAt && (
            <p>Starts: {manilaDateTime.format(new Date(schedule.startsAt))}</p>
          )}
          {schedule.endsAt && (
            <p>Ends: {manilaDateTime.format(new Date(schedule.endsAt))}</p>
          )}
          {schedule.description && <p>{schedule.description}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function DistrictSchedulesPage({ params }: SchedulesPageProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">District Feast Schedules</h1>
      <p className="mb-6 text-sm">All times are shown in Manila time.</p>

      <Suspense fallback={<p>Loading schedules…</p>}>
        <ScheduleList params={params} />
      </Suspense>
    </main>
  );
}