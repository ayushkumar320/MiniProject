"use client";
// Single-series charts in the primary hue (no legend needed; the title names the series).
// Each chart has a visually hidden data table for screen readers.
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Datum = { label: string; value: number };

const axis = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false, axisLine: false } as const;

function ChartTooltip({ active, payload, suffix }: { active?: boolean; payload?: { payload: Datum }[]; suffix: string }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]!.payload;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-foreground">{d.label}</p>
      <p className="text-muted-foreground tabular-nums">{d.value}{suffix}</p>
    </div>
  );
}

function SrTable({ data, title, suffix }: { data: Datum[]; title: string; suffix: string }) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{d.value}{suffix}</td></tr>)}</tbody>
    </table>
  );
}

export function BarChartView({ data, title, suffix = "", max, height = 240 }: { data: Datum[]; title: string; suffix?: string; max?: number; height?: number }) {
  if (data.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No data yet.</p>;
  return (
    <figure>
      <div aria-hidden="true" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" {...axis} interval={0} tick={{ fontSize: 11 }} />
            <YAxis {...axis} domain={[0, max ?? "auto"]} allowDecimals={false} width={44} />
            <Tooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltip suffix={suffix} />} />
            <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <SrTable data={data} title={title} suffix={suffix} />
    </figure>
  );
}

export function LineChartView({ data, title, suffix = "", max, height = 240 }: { data: Datum[]; title: string; suffix?: string; max?: number; height?: number }) {
  if (data.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No data yet.</p>;
  return (
    <figure>
      <div aria-hidden="true" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" {...axis} tick={{ fontSize: 11 }} />
            <YAxis {...axis} domain={[0, max ?? "auto"]} width={44} />
            <Tooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltip suffix={suffix} />} />
            <Line type="monotone" dataKey="value" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <SrTable data={data} title={title} suffix={suffix} />
    </figure>
  );
}
