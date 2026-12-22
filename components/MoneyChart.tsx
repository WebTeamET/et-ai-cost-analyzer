'use client';

/* "Where your money goes": donut with the total in the middle + a ranked list with share and amount */
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { money, type View } from '@/lib/format';
import { moneySlices } from '@/lib/slices';

export default function MoneyChart({ data, view }: { data: { name: string; cost: number }[]; view: View }) {
  const { slices, total } = moneySlices(data);

  return (
    <div className="money">
      <div className="money-donut">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="cost" nameKey="label" innerRadius="70%" outerRadius="100%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
              {slices.map((s) => <Cell key={s.label} fill={s.color} />)}
            </Pie>
            <Tooltip formatter={(v, name) => [money(Number(v), view, true), name]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="money-total" aria-hidden="true">
          <b>{money(total, view)}</b>
          <span>{view.per === 'year' ? 'a year' : 'a month'}</span>
        </div>
      </div>

      <ol className="money-list" aria-label="Spend by part, most expensive first">
        {slices.map((s, i) => (
          <li key={s.label}>
            <div className="money-row">
              <i style={{ background: s.color }} aria-hidden="true" />
              <span className="money-name" title={s.name}>{s.label}</span>
              {i === 0 && <span className="money-top">Costs the most</span>}
              <span className="money-share">{s.share}</span>
              <b>{money(s.cost, view)}</b>
            </div>
            <div className="money-track"><div style={{ width: `${s.pct}%`, background: s.color }} /></div>
          </li>
        ))}
      </ol>
    </div>
  );
}
