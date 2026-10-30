import { Iterations } from "@/components/Iterations";
import { storyFacts } from "@/lib/storyFacts";

export default function IterationsPage() {
  return <Iterations facts={storyFacts()} />;
}
