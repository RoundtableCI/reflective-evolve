import type { StoryFacts } from "@/components/Story";
import { bakedRun } from "./baked";
import { experiment, isProven } from "./experiment";
import { totalScore } from "./format";

// Read on the server and passed down, so the landing bundle does not carry the sample runs.
export function storyFacts(): StoryFacts {
  const { proven, trials, task_signature } = experiment;
  return {
    oldTotal: totalScore([70, 40, 60, 55]),
    newTotal: totalScore([92, 75, 60, 70]),
    offTotal: proven.off_total,
    onTotal: proven.on_total,
    delta: proven.delta,
    proven: isProven(experiment),
    trials,
    task: task_signature,
    finding: bakedRun("run-a-lru")?.findings.V1[0].issue ?? "",
  };
}
