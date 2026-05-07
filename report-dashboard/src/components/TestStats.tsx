import React from "react";

interface TestStatsProps {
  total: number;
  passed: number;
  failed: number;
  pending: number;
  duration: number;
}

const TestStats: React.FC<TestStatsProps> = ({ total, passed, failed, pending, duration }) => {
  const passRate = total ? ((passed / total) * 100).toFixed(1) : "0.0";

  return (
    <div className="p-4 bg-white rounded-2xl shadow-md">
      <h2 className="text-lg font-semibold mb-2">Test Summary</h2>
      <p>Total tests: {total}</p>
      <p>✅ Passed: {passed}</p>
      <p>❌ Failed: {failed}</p>
      <p>⏳ Pending: {pending}</p>
      <p>🕓 Duration: {duration}s</p>
      <p>📊 Pass rate: {passRate}%</p>
    </div>
  );
};

export default TestStats;

