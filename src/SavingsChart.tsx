import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface SavingsChartProps {
  cacheSavings: number;
  batchSavings: number;
  commitmentSavings: number;
}

function SavingsChart({
  cacheSavings,
  batchSavings,
  commitmentSavings,
}: SavingsChartProps) {
  const data = [
    { name: "Caching", savings: cacheSavings },
    { name: "Batching", savings: batchSavings },
    { name: "Commitment", savings: commitmentSavings },
  ];

  return (
    <div className="chart-container">
      <h3>Savings Breakdown</h3>

      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="name" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="savings" fill="#7c3aed" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default SavingsChart;