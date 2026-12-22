'use client';

/* "Spend over time": a bar per day in soft theme gold; the busiest day uses the
   Encircle gold → orange-red gradient (--s1 → --s3 on encircle-ai.vercel.app) */
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money, type View } from '@/lib/format';

const dayLabel = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function SpendTrend({ byDay, busiestDay, view }: { byDay: { day: string; cost: number }[]; busiestDay: string; view: View }) {
  const daily: View = { ...view, per: 'month' }; // a day's spend is never multiplied up
  return (
    <div className="trend-chart" role="img" aria-label={`Daily AI spend from ${dayLabel(byDay[0].day)} to ${dayLabel(byDay[byDay.length - 1].day)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={byDay} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="trend-day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f9cf6a" /><stop offset="1" stopColor="#fbe3a3" /></linearGradient>
            <linearGradient id="trend-busiest" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8521c" /><stop offset="1" stopColor="#f9b233" /></linearGradient>
          </defs>
          <XAxis dataKey="day" tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 12, fill: '#4b5058' }} />
          <YAxis hide />
          <Tooltip cursor={{ fill: 'rgba(237,168,0,.08)' }} labelFormatter={(d) => dayLabel(String(d))} formatter={(v) => [money(Number(v), daily), 'Spend']} />
          <Bar dataKey="cost" radius={[6, 6, 0, 0]} isAnimationActive={false}>
            {byDay.map((d) => <Cell key={d.day} fill={d.day === busiestDay ? 'url(#trend-busiest)' : 'url(#trend-day)'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
