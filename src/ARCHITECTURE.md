
# Meterline — System Architecture

## 1. Overview

Meterline is a React and TypeScript web application that estimates LLM API costs and calculates potential savings through optimization techniques.

## 2. Technology Stack

- Frontend: React
- Programming language: TypeScript
- Build tool: Vite
- Charts: Recharts
- Styling: CSS

## 3. Application Structure

```text
llm-cost-optimizer/
├── src/
│   ├── utils/
│   │   ├── costCalculator.ts
│   │   ├── modelOptimizer.ts
│   │   └── optimizationEngine.ts
│   ├── App.tsx
│   ├── App.css
│   └── main.tsx
├── PRICING_SOURCES.md
├── README.md
└── ARCHITECTURE.md
```

## 4. Main Components

### App.tsx
Collects workload information, manages application state, displays results and renders charts.

### costCalculator.ts
Calculates the estimated monthly cost using request volume, input tokens, output tokens and token prices.

### modelOptimizer.ts
Compares estimated monthly costs across the configured models.

### optimizationEngine.ts
Estimates potential savings from:
- Prompt caching
- Batch processing
- Committed-capacity discounts

## 5. Data Flow

1. The user enters workload information.
2. The application creates a workload object.
3. The cost calculator calculates the current monthly cost.
4. The model optimizer compares model costs.
5. The optimization engine estimates possible savings.
6. React displays the results and chart.

## 6. Calculation Approach

All cost calculations are deterministic and performed using TypeScript.

The current prototype does not require an external AI API to calculate costs.

## 7. Limitations

- Provider prices are configured manually.
- Model quality is not independently benchmarked.
- Optimization discounts are assumptions.
- The current prototype uses client-side calculations.
