
# Meterline — LLM Cost Optimizer

Meterline is a web application that helps businesses estimate and optimize their monthly Large Language Model (LLM) API spending.

## Features

- Calculate monthly LLM API costs.
- Compare estimated costs across different models.
- Estimate savings from prompt caching.
- Estimate savings from batch processing.
- Calculate a committed-capacity discount.
- Display optimization results using a chart.
- Accept custom input and output token prices.

## Technology Stack

- React
- TypeScript
- Vite
- Recharts
- CSS

## Getting Started

### Requirements

- Node.js
- npm

### Installation

Clone or download this project and open its folder in a terminal.

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal.

## Pricing Assumptions

Prices are estimates in USD per million tokens.

Refer to `PRICING_SOURCES.md` for provider pricing references and assumptions.

Optimization discounts are prototype assumptions and may not represent actual provider discounts.

## Important Disclaimer

Cost estimates do not guarantee equivalent model quality or actual billing amounts. Verify provider prices and test model quality before making production decisions.
