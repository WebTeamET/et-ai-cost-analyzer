'use client';

/* "Spend over time": a bar per day, with the busiest day in gold */
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money, type View } from '@/lib/format';

const dayLabel = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function SpendTrend({ byDay, busiestDay, view }: { byDay: { day: string; cost: number }[]; busiestDay: string; view: View }) {
  const daily: View = { ...view, per: 'month' }; // a day's spend is never multiplied up
  return (
    <div className="trend-chart" role="img" aria-label={`Daily AI spend from ${dayLabel(byDay[0].day)} to ${dayLabel(byDay[byDay.length - 1].day)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={byDay} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <XAxis dataKey="day" tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 12, fill: '#4b5058' }} />
          <YAxis hide />
          <Tooltip cursor={{ fill: 'rgba(237,168,0,.08)' }} labelFormatter={(d) => dayLabel(String(d))} formatter={(v) => [money(Number(v), daily), 'Spend']} />
          <Bar dataKey="cost" radius={[6, 6, 0, 0]} isAnimationActive={false}>
            {byDay.map((d) => <Cell key={d.day} fill={d.day === busiestDay ? '#eda800' : '#141414'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
