"use client";

import { useState } from "react";
import { Story, type HeroVariant, type StoryFacts } from "./Story";

const ITERATIONS: { id: HeroVariant; name: string; note: string }[] = [
  { id: "horizon", name: "A Horizon", note: "Headline resting on the waterline" },
  { id: "wordmark", name: "B Wordmark", note: "The name is the reflection" },
  { id: "sealed", name: "C Sealed", note: "Redacted until you touch the water" },
];

export function Iterations({ facts }: { facts: StoryFacts }) {
  const [active, setActive] = useState(0);
  const current = ITERATIONS[active];

  return (
    <main>
      <Story key={current.id} variant={current.id} facts={facts} />
      <nav className="iter-nav frost" aria-label="Hero iterations">
        {ITERATIONS.map((iteration, i) => (
          <button key={iteration.id} type="button" className="btn" aria-pressed={i === active} onClick={() => setActive(i)}>
            {iteration.name}
          </button>
        ))}
        <span className="notice">{current.note}</span>
      </nav>
    </main>
  );
}
