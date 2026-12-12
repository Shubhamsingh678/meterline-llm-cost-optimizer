
import { useState, lazy, Suspense } from "react";
const SavingsChart = lazy(() => import("./SavingsChart"));
import "./App.css";

import { calculateMonthlyCost } from "./utils/costCalculator";
import { compareModels } from "./utils/modelOptimizer";
import { calculateOptimization } from "./utils/optimizationEngine";



function App() {
  const [requests, setRequests] = useState(100000);
  const [inputTokens, setInputTokens] = useState(1000);
  const [outputTokens, setOutputTokens] = useState(500);
  const [inputPrice, setInputPrice] = useState(2);
  const [outputPrice, setOutputPrice] = useState(8);

  const [monthlyCost, setMonthlyCost] = useState<number | null>(null);

  const [modelResults, setModelResults] = useState<
    ReturnType<typeof compareModels> | null
  >(null);

  const [taskType, setTaskType] = useState("Customer support");
  const [quality, setQuality] = useState("High");
  const [repeatedPrefix, setRepeatedPrefix] = useState(30);
  const [batchableShare, setBatchableShare] = useState(20);

  const [optimizationResults, setOptimizationResults] = useState<
    ReturnType<typeof calculateOptimization> | null
  >(null);
  const [description, setDescription] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
async function handleAIIntake() {
  if (!description.trim()) {
    alert("Please describe your LLM workload first.");
    return;
  }

  try {
    setIsExtracting(true);

    const response = await fetch("http://localhost:3000/api/intake", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ description }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Could not process workload."
      );
    }

    setRequests(result.data.requests);
    setInputTokens(result.data.inputTokens);
    setOutputTokens(result.data.outputTokens);
    setTaskType(result.data.taskType);
    setQuality(result.data.quality);
    setRepeatedPrefix(result.data.repeatedPrefix);
    setBatchableShare(result.data.batchableShare);

    alert("AI successfully extracted your workload!");
  } catch (error) {
    console.error("AI intake error:", error);

    if (error instanceof TypeError) {
      alert("Cannot connect to the backend. Make sure the server is running.");
    } else if (error instanceof Error) {
      alert(error.message);
    } else {
      alert("AI extraction failed. Please try again.");
    }
  } finally {
    setIsExtracting(false);
  }
}
  function handleCalculate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
        const numericValues = [
      requests,
      inputTokens,
      outputTokens,
      inputPrice,
      outputPrice,
      repeatedPrefix,
      batchableShare,
    ];

    if (
      numericValues.some(
        (value) => !Number.isFinite(value) || value < 0
      )
    ) {
      alert("Please enter valid non-negative numbers in all fields.");
      return;
    }

    if (
      !Number.isInteger(requests) ||
      !Number.isInteger(inputTokens) ||
      !Number.isInteger(outputTokens)
    ) {
      alert("Requests and token counts must be whole numbers.");
      return;
    }

    if (
      repeatedPrefix > 100 ||
      batchableShare > 100
    ) {
      alert("Percentages must be between 0 and 100.");
      return;
    }

    const workload = {
      requests,
      inputTokens,
      outputTokens,
      inputPrice,
      outputPrice,
    };

    const cost = calculateMonthlyCost(workload);
    setMonthlyCost(cost);

    setModelResults(
  compareModels(workload, {
    taskType,
    quality,
  })
);

    setOptimizationResults(
      calculateOptimization(workload, {
        repeatedPrefix,
        batchableShare,
      })
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>Meterline</h2>
        <p className="tagline">LLM Cost Optimizer</p>

        <nav>
          <a className="active" href="#">Overview</a>
          <a href="#cost-analysis">Cost Analysis</a>
          <a href="#model-comparison">Model Comparison</a>
          <a href="#optimization-results">Optimization</a>
        </nav>

        <div className="sidebar-bottom">
          <p>LLM COST OPTIMIZER</p>
          <small>Find savings. Keep quality.</small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">WORKSPACE / OVERVIEW</p>
            <h1>LLM Cost Analysis</h1>
          </div>

          <span className="status">● Prototype</span>
        </header>

        <section className="intro">
          <h2>Stop overspending on AI.</h2>
          <p>
            Understand your LLM spending and discover ways to reduce costs
            without sacrificing output quality.
          </p>
        </section>
<section className="intro">
  <h2>Describe your AI workload</h2>
  <p>
    Explain your monthly API usage in plain English. Gemini will
    extract the workload details for you.
  </p>

  <textarea
    value={description}
    onChange={(e) => setDescription(e.target.value)}
    placeholder="Example: We handle 10000 customer support requests monthly. Each request uses 800 input tokens and 300 output tokens..."
    rows={4}
  />

  <button onClick={handleAIIntake} disabled={isExtracting}>
    {isExtracting ? "Analyzing..." : "Analyze with AI"}
  </button>
  <p className="review-note">
  AI-extracted values are estimates. Please review all fields
  before calculating your costs.
</p>
</section>
        {/* SUMMARY CARDS */}

        <section className="stats">
          <div className="stat-card">
            <p>Estimated monthly spend</p>
            <h2>
              {monthlyCost === null
                ? "$0.00"
                : `$${monthlyCost.toFixed(2)}`}
            </h2>
            <small>Based on your workload</small>
          </div>

          <div className="stat-card">
            <p>Optimized monthly spend</p>
            <h2>
              {optimizationResults
                ? `$${optimizationResults.optimizedCost.toFixed(2)}`
                : "$0.00"}
            </h2>
            <small>After estimated optimizations</small>
          </div>

          <div className="stat-card">
            <p>Potential monthly savings</p>
            <h2>
              {optimizationResults
                ? `$${optimizationResults.totalSavings.toFixed(2)}`
                : "$0.00"}
            </h2>
            <small>
              {optimizationResults
                ? `${optimizationResults.savingsPercentage.toFixed(1)}% estimated savings`
                : "Calculate to see potential savings"}
            </small>
          </div>
        </section>

        {/* WORKLOAD INPUT FORM */}

        <section className="workspace" id="cost-analysis">
          <div className="section-heading">
            <h2>Analyze your AI workload</h2>
            <p>Enter your monthly usage and model pricing.</p>
          </div>

          <form className="analysis-form" onSubmit={handleCalculate}>
            <label>
              Monthly requests
              <input
                type="number"
                min="0"
                value={requests}
                onChange={(e) => setRequests(Number(e.target.value))}
                required
              />
            </label>

            <label>
              Average input tokens per request
              <input
                type="number"
                min="0"
                value={inputTokens}
                onChange={(e) => setInputTokens(Number(e.target.value))}
                required
              />
            </label>

            <label>
              Average output tokens per request
              <input
                type="number"
                min="0"
                value={outputTokens}
                onChange={(e) => setOutputTokens(Number(e.target.value))}
                required
              />
            </label>

            <label>
              Input price per million tokens ($)
              <input
                type="number"
                min="0"
                step="any"
                value={inputPrice}
                onChange={(e) => setInputPrice(Number(e.target.value))}
                required
              />
            </label>

            <label>
              Output price per million tokens ($)
              <input
                type="number"
                min="0"
                step="any"
                value={outputPrice}
                onChange={(e) => setOutputPrice(Number(e.target.value))}
                required
              />
            </label>

            <label>
              Task type
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value)}
              >
                <option>Customer support</option>
                <option>Content generation</option>
                <option>Code generation</option>
                <option>Data extraction</option>
                <option>Research and analysis</option>
              </select>
            </label>

            <label>
              Required output quality
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
              >
                <option>High</option>
                <option>Medium</option>
                <option>Basic</option>
              </select>
            </label>

            <label>
              Repeated input prefix (%)
              <input
                type="number"
                min="0"
                max="100"
                value={repeatedPrefix}
                onChange={(e) =>
                  setRepeatedPrefix(Number(e.target.value))
                }
              />
            </label>

            <label>
              Batchable requests (%)
              <input
                type="number"
                min="0"
                max="100"
                value={batchableShare}
                onChange={(e) =>
                  setBatchableShare(Number(e.target.value))
                }
              />
            </label>

            <button type="submit">
              Calculate monthly cost →
            </button>
          </form>
        </section>

        {/* MODEL COMPARISON */}

        {modelResults && (
          <section className="workspace" id="model-comparison">
            <h2>Model Cost Comparison</h2>
            <p className="info-text">
  Model rankings are based on estimated cost, not verified quality.
  Test models with your actual workload before switching.
</p>
            <p>Compare estimated monthly costs across models.</p>

            {modelResults.map((model) => (
              <div key={model.name} className="stat-card">
                <h3>{model.name}</h3>
                <h2>${model.monthlyCost.toFixed(2)}</h2>
                <p>
                  Monthly savings: ${model.monthlySavings.toFixed(2)}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* OPTIMIZATION RESULTS */}

        {optimizationResults && (
          <section className="workspace" id="optimization-results">
            <h2>Optimization Results</h2>
            <p>Estimated savings from optimization techniques.</p>

            <div className="stat-card">
              <h3>Current Monthly Cost</h3>
              <h2>
                ${optimizationResults.currentCost.toFixed(2)}
              </h2>
            </div>

            <div className="stat-card">
              <h3>Prompt Caching Savings</h3>
              <h2>
                ${optimizationResults.cacheSavings.toFixed(2)}
              </h2>
            </div>

            <div className="stat-card">
              <h3>Batch Processing Savings</h3>
              <h2>
                ${optimizationResults.batchSavings.toFixed(2)}
              </h2>
            </div>

            <div className="stat-card">
              <h3>Committed Capacity Savings</h3>
              <h2>
                ${optimizationResults.commitmentSavings.toFixed(2)}
              </h2>
            </div>

            <div className="stat-card">
              <h3>Optimized Monthly Cost</h3>
              <h2>
                ${optimizationResults.optimizedCost.toFixed(2)}
              </h2>
            </div>

            <div className="stat-card">
              <h3>Total Monthly Savings</h3>
              <h2>
                ${optimizationResults.totalSavings.toFixed(2)}
              </h2>
              <p>
                {optimizationResults.savingsPercentage.toFixed(2)}%
                estimated savings
              </p>
            </div>

            

         {/* SAVINGS CHART */}

<Suspense fallback={<p>Loading savings chart...</p>}>
  <SavingsChart
    cacheSavings={optimizationResults.cacheSavings}
    batchSavings={optimizationResults.batchSavings}
    commitmentSavings={optimizationResults.commitmentSavings}
  />
</Suspense>

            {/* ASSUMPTIONS */}

            <div className="assumptions">
              <h3>Calculation assumptions</h3>

              <ul>
                <li>
                  Prompt caching: 50% assumed discount on eligible
                  repeated input tokens.
                </li>
                <li>
                  Batch processing: 30% assumed discount on the
                  remaining batchable spend.
                </li>
                <li>
                  Committed capacity: 20% discount applied to the
                  remaining spend.
                </li>
              </ul>

              <p>
                These are prototype assumptions, not guaranteed
                provider discounts. Actual savings depend on provider
                pricing and eligibility.
              </p>
            </div>
          </section>
        )}

        <footer>
          Meterline · LLM Cost Optimizer · Built for smarter AI spending
        </footer>
      </main>
    </div>
  );
}

export default App;
