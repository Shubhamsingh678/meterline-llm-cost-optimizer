
import type { Workload } from "./costCalculator";

interface Model {
  name: string;
  provider: string;
  inputPrice: number;
  outputPrice: number;
}

export function compareModels(
  workload: Workload,
  criteria: {
    taskType: string;
    quality: string;
  }
) {
  const models: Model[] = [
    {
      name: "Current model (your pricing)",
      provider: "Custom",
      inputPrice: workload.inputPrice,
      outputPrice: workload.outputPrice,
    },
    {
      name: "GPT-6.2 Sol",
      provider: "OpenAI",
      inputPrice: 1.00,
      outputPrice: 5.00,
    },
    {
      name: "Gemini 3.8 Flash",
      provider: "Google",
      inputPrice: 0.75,
      outputPrice: 3.75,
    },
    {
      name: "Mistral Small 4",
      provider: "Mistral",
      inputPrice: 0.15,
      outputPrice: 0.60,
    },
    {
      name: "DeepSeek V4.1 Flash (off-peak)",
      provider: "DeepSeek",
      inputPrice: 0.15,
      outputPrice: 0.60,
    },
  ];

  const results = models.map((model) => {
    const inputCost =
      (workload.requests * workload.inputTokens / 1_000_000) *
      model.inputPrice;

    const outputCost =
      (workload.requests * workload.outputTokens / 1_000_000) *
      model.outputPrice;

    return {
      name: model.name,
      provider: model.provider,
      monthlyCost: inputCost + outputCost,
    };
  });

  const currentCost = results[0].monthlyCost;

  return results.map((model) => {
    const monthlySavings = currentCost - model.monthlyCost;

    let recommendationNote: string;

    if (model.provider === "Custom") {
      recommendationNote =
        "Your current model is the baseline for comparison.";
    } else if (monthlySavings > 0) {
      recommendationNote =
        "Lower estimated cost than your current model. " +
        "Verify task quality before switching.";
    } else if (monthlySavings < 0) {
      recommendationNote =
        "Higher estimated cost than your current model.";
    } else {
      recommendationNote =
        "Same estimated cost as your current model.";
    }

    return {
      ...model,
      monthlySavings,
      taskType: criteria.taskType,
      qualityRequirement: criteria.quality,
      recommendationNote,
    };
  });
}
