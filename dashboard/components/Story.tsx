"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createMelt, type Melt } from "@/lib/melt";
import { createWater, type Water } from "@/lib/water";
import { FloodLink } from "./Flood";
import { GlassNav, trackGlassLight } from "./GlassNav";
import { Develop, Glyph } from "./ui";

export type HeroVariant = "horizon" | "wordmark" | "sealed";

export interface StoryFacts {
  oldTotal: number;
  newTotal: number;
  offTotal: number;
  onTotal: number;
  delta: number;
  finding: string;
}

interface Beat {
  title: string[];
  note: string;
  datum?: string;
  verified?: boolean;
}

const HOOK: Record<HeroVariant, string[]> = {
  horizon: ["Self-improving agents"],
  wordmark: ["Reflections"],
  sealed: ["Self-improving agents"],
};

const TAGLINE = "They prove they improved, and they leave behind memory other agents can inherit.";

const beatsFor = (variant: HeroVariant, facts: StoryFacts): Beat[] => [
  { title: HOOK[variant], note: TAGLINE },
  {
    title: ["An agent writes V1."],
    note: "The generator solves a real coding task. First attempts usually break at the edges.",
    datum: `Example: ${facts.finding}`,
  },
  {
    title: ["A different model", "reads it."],
    note: "The critic is a separate model, so the generator never grades itself. Its findings drive the next version.",
  },
  {
    title: ["A harness scores", "every version."],
    note: "Tests, adversarial cases, benchmarks and a bounded rubric produce integers a circuit can check.",
    datum: `Example: ${facts.oldTotal} to ${facts.newTotal}`,
  },
  {
    title: ["The improvement", "is proven."],
    note: "An EZKL proof shows the new score beats the old one under committed weights, and Sepolia pays the agent. It does not prove the harness ran honestly.",
    datum: "improved = 1",
    verified: true,
  },
  {
    title: ["What it learned", "stays learned."],
    note: "The diff and critique go to IPFS, and the CID goes on-chain. Entries earn trust from verified reuse. Failures are kept too, as things to avoid.",
  },
  {
    title: ["The next agent", "starts ahead."],
    note: `Agent B inherits that memory. Sample V1 scores: ${facts.offTotal} without it, ${facts.onTotal} with it.`,
    datum: `+${facts.delta} sample`,
  },
];

const PROVE = 4;
// How long a headline rests, then how long it takes to go under. These match story.css.
const REST = 0.2;
const TRAVEL = 0.3;
const SINK_DEPTH = 1.08;

// Scroll speed that counts as full force, in pixels per millisecond.
const FULL_SPEED = 2;
// In milliseconds, so the water behaves the same on a fast laptop and a slow projector.
const RISE_MS = 50;
const FALL_MS = 340;
// The wiggle trails the water, so it swells and settles instead of pumping with every wheel notch.
const MELT_MS = 170;
// How far the type bends at full force, in ems.
const MELT_EM = 0.11;

const GLASS_WORD = "agents";
// Paints the glass word on canvas. Keep these in step with [data-glass] in story.css.
const GLASS_STOPS: [number, string][] = [
  [0, "#ffffff"],
  [0.3, "rgb(190 228 250 / 0.95)"],
  [0.52, "rgb(84 156 205 / 0.88)"],
  [0.68, "rgb(120 196 236 / 0.9)"],
  [0.82, "#ffffff"],
  [1, "rgb(150 208 240 / 0.9)"],
];
const GLASS_RIM = "rgb(255 255 255 / 0.85)";
const GLASS_RIM_PX = 1.5;
const GLASS_GLOW = "rgb(130 205 250 / 0.42)";
const GLASS_GLOW_PX = 11;

const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high);

// Read from the page, because the font's own metrics are not rounded the way the browser's are.
function ascentOf(word: HTMLElement) {
  const probe = document.createElement("span");
  probe.style.cssText = "display:inline-block;width:0;height:0";
  word.prepend(probe);
  const ascent = probe.getBoundingClientRect().bottom - word.getBoundingClientRect().top;
  probe.remove();
  return ascent;
}

// Headlines are drawn word by word from where the DOM put each word, so a canvas copy stays
// aligned with the real text at every width, including when the lines wrap. Returns the type size.
function paintWords(context: CanvasRenderingContext2D, box: DOMRect, title: HTMLElement, mirrored: boolean) {
  const style = getComputedStyle(title);
  const sunk = new DOMMatrixReadOnly(style.transform).m42;
  context.clearRect(0, 0, box.width, box.height);
  context.textBaseline = "alphabetic";
  context.textRendering = "geometricPrecision";
  if ("letterSpacing" in context) context.letterSpacing = style.letterSpacing;
  context.save();
  if (mirrored) context.scale(1, -1);
  const words = title.querySelectorAll<HTMLElement>("[data-word]");
  const ascent = words.length ? ascentOf(words[0]) : 0;
  const ratio = window.devicePixelRatio || 1;
  words.forEach((word) => {
    // The water always shows the clean cut, even under a redacted headline.
    context.font = `400 ${style.fontSize} ${mirrored ? "Redaction" : getComputedStyle(word).fontFamily}`;
    const rect = word.getBoundingClientRect();
    // The browser pushes each baseline down onto a whole device pixel, so this does too.
    const baseline = Math.ceil((rect.top - sunk + ascent) * ratio - 0.01) / ratio;
    const glass = !mirrored && word.dataset.glass !== undefined;
    context.fillStyle = mirrored ? "#fff" : getComputedStyle(word).color;
    if (glass) {
      const top = rect.top - sunk - box.top;
      const fill = context.createLinearGradient(0, top, 0, top + rect.height);
      GLASS_STOPS.forEach(([at, color]) => fill.addColorStop(at, color));
      context.fillStyle = fill;
      // Canvas shadows ignore the context's scale, so this one is set in bitmap pixels.
      context.shadowColor = GLASS_GLOW;
      context.shadowBlur = GLASS_GLOW_PX * ratio;
    }
    context.fillText(word.textContent ?? "", rect.left - box.left, baseline - box.top);
    if (glass) {
      context.shadowColor = "transparent";
      context.strokeStyle = GLASS_RIM;
      context.lineWidth = GLASS_RIM_PX;
      context.strokeText(word.textContent ?? "", rect.left - box.left, baseline - box.top);
    }
  });
  context.restore();
  return parseFloat(style.fontSize);
}

function Words({ lines, glass }: { lines: string[]; glass?: string }) {
  return (
    <>
      {lines.map((line, l) => (
        <span key={line}>
          {line.split(" ").map((word, w) => (
            <span key={`${word}-${w}`}>
              {w ? " " : ""}
              <span data-word data-glass={word === glass || undefined}>
                {word}
              </span>
            </span>
          ))}
          {l < lines.length - 1 ? <br /> : null}
        </span>
      ))}
    </>
  );
}

export function Story({ variant = "horizon", facts }: { variant?: HeroVariant; facts: StoryFacts }) {
  const beats = useMemo(() => beatsFor(variant, facts), [variant, facts]);
  const [active, setActive] = useState(0);
  // Only the sealed headline starts redacted, and it stays so until someone touches the water.
  const [hookProven, setHookProven] = useState(variant !== "sealed");
  const [flowing, setFlowing] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const meltCanvas = useRef<HTMLCanvasElement>(null);
  const titles = useRef<(HTMLElement | null)[]>([]);
  const water = useRef<Water | null>(null);
  const meltLayer = useRef<Melt | null>(null);
  const trail = useRef<{ x: number; y: number } | null>(null);
  const beat = useRef(0);
  const sealed = variant === "sealed";
  const last = beats.length - 1;

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;

    if (!reduced && canvas.current) {
      document.fonts.load('48px "Redaction"').then(() => {
        if (cancelled || !canvas.current) return;
        water.current = createWater(canvas.current, (context, box) => {
          const title = titles.current[beat.current];
          if (title) paintWords(context, box, title, true);
        });
        if (water.current) setFlowing(true);
        if (!meltCanvas.current) return;
        meltLayer.current = createMelt(meltCanvas.current, (context, box) => {
          const title = titles.current[beat.current];
          return title ? paintWords(context, box, title, false) : 0;
        });
      });
    }

    return () => {
      cancelled = true;
      water.current?.destroy();
      water.current = null;
      meltLayer.current?.destroy();
      meltLayer.current = null;
    };
  }, []);

  // The page itself never moves: scroll position only drives this one stage. Lenis smooths
  // it, and it still scrolls natively, so this works with or without Lenis.
  useEffect(() => {
    const update = () => {
      const range = document.documentElement.scrollHeight - window.innerHeight;
      const position = range > 0 ? clamp(window.scrollY / range) * last : 0;
      stage.current?.style.setProperty("--pos", position.toFixed(4));

      const nearest = Math.round(position);
      const sink = clamp((Math.abs(position - nearest) - REST) / TRAVEL);
      if (nearest !== beat.current) {
        // Both headlines are fully under here, so the reflection can change unseen.
        beat.current = nearest;
        setActive(nearest);
        water.current?.redraw();
        water.current?.splash();
        meltLayer.current?.redraw();
      }
      const shift = sink * (titles.current[nearest]?.offsetHeight ?? 0) * SINK_DEPTH;
      water.current?.setShift(shift);
      meltLayer.current?.setShift(shift);

      // The verified line comes up as this headline comes to rest.
      const cleared = clamp((position - (PROVE - 0.2)) / 0.2);
      stage.current?.style.setProperty("--clear", cleared.toFixed(3));
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [last]);

  // Scroll speed is the energy of the whole scene. It rises fast and dies away slowly, so a
  // hard scroll leaves the water moving for a moment after the page has stopped.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let lastY = window.scrollY;
    let lastTime = performance.now();
    let direction = 1;
    let energy = 0;
    let melt = 0;
    let flowed = 0;
    let resting = true;

    const liquid = (now: number) => {
      frame = requestAnimationFrame(liquid);
      const elapsed = Math.max(now - lastTime, 1);
      lastTime = now;
      const y = window.scrollY;
      const moved = y - lastY;
      lastY = y;
      if (moved) direction = Math.sign(moved);
      const force = clamp(Math.abs(moved) / elapsed / FULL_SPEED);
      energy += (force - energy) * (1 - Math.exp(-elapsed / (force > energy ? RISE_MS : FALL_MS)));
      melt += (energy - melt) * (1 - Math.exp(-elapsed / MELT_MS));

      if (energy < 0.006 && melt < 0.006) {
        if (resting) return;
        // Back to the real text: the canvas only stands in while the type is moving.
        resting = true;
        energy = 0;
        melt = 0;
        delete stage.current?.dataset.melting;
        water.current?.stir(0, direction);
        return;
      }
      if (resting) meltLayer.current?.redraw();
      resting = false;
      water.current?.stir(energy, direction);

      if (!meltLayer.current || !stage.current) return;
      flowed += (0.0012 + melt * 0.0014) * elapsed;
      meltLayer.current.draw(melt * MELT_EM, flowed);
      stage.current.dataset.melting = "on";
    };

    frame = requestAnimationFrame(liquid);
    return () => cancelAnimationFrame(frame);
  }, []);

  // Moving fast pushes more water, and the path is interpolated so a quick swipe leaves a wake.
  const onMove = (event: React.PointerEvent) => {
    if (!water.current) return;
    const { clientX: x, clientY: y } = event;
    const from = trail.current ?? { x, y };
    const distance = Math.hypot(x - from.x, y - from.y);
    const strength = Math.min(0.14 + distance / 170, 0.5);
    const steps = Math.min(Math.ceil(distance / 14), 12) || 1;
    for (let i = 1; i <= steps; i++) {
      water.current.poke(from.x + ((x - from.x) * i) / steps, from.y + ((y - from.y) * i) / steps, strength / steps + 0.05, 3);
    }
    trail.current = { x, y };
    if (sealed && y > (canvas.current?.getBoundingClientRect().top ?? Infinity)) setHookProven(true);
  };

  const onDown = (event: React.PointerEvent) => {
    water.current?.poke(event.clientX, event.clientY, 0.9, 5);
    if (sealed) setHookProven(true);
  };

  return (
    <section className="story" style={{ "--beats": beats.length } as React.CSSProperties}>
      <div
        ref={stage}
        className="stage"
        data-variant={variant}
        data-water={flowing ? "on" : "off"}
        onPointerMove={onMove}
        onPointerDown={onDown}
        onPointerLeave={() => {
          trail.current = null;
        }}
      >
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <filter id="water" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.008 0.09" numOctaves="2" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>

        <div className="stage-id label">
          <span className="exhibit">
            Exhibit {String(active).padStart(2, "0")}
            <span className="ticks" aria-hidden="true">
              {beats.map((_, i) => (
                <i key={i} data-on={i <= active} />
              ))}
            </span>
          </span>
          <span>CBIT Hacktoberfest 26</span>
          <span>Team Hocking</span>
        </div>
        <GlassNav />

        <div className="titles">
          {beats.map((item, i) => {
            const Heading = i === 0 ? "h1" : "h2";
            return (
              <Heading
                key={item.title.join(" ")}
                ref={(element: HTMLElement | null) => {
                  titles.current[i] = element;
                }}
                className="beat-title"
                data-hook={i === 0 || undefined}
                style={{ "--i": i } as React.CSSProperties}
                aria-label={item.title.join(" ")}
              >
                {i === 0 ? (
                  <Develop proven={hookProven}>
                    <Words lines={item.title} glass={GLASS_WORD} />
                  </Develop>
                ) : (
                  <Words lines={item.title} />
                )}
              </Heading>
            );
          })}
        </div>

        <canvas ref={meltCanvas} className="melt" aria-hidden="true" />
        <canvas ref={canvas} className="water" aria-hidden="true" />
        <div className="reflection" data-hook={active === 0 || undefined} aria-hidden="true">
          {beats[active].title.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>

        <div className="foot">
          <div className="notes">
            {beats.map((item, i) => (
              <div key={item.note} className="beat-note" style={{ "--i": i } as React.CSSProperties}>
                <p>{item.note}</p>
                {item.datum ? (
                  <p className="beat-datum" data-verified={item.verified || undefined}>
                    {item.datum}
                  </p>
                ) : null}
              </div>
            ))}
            {sealed && !hookProven ? <p className="touch-hint">Touch the water.</p> : null}
          </div>
          <span className="scroll-hint label" aria-hidden="true">
            Scroll
          </span>
          <FloodLink className="cta glass" href="/run/run-a-lru?play=1" onPointerMove={trackGlassLight}>
            <Glyph name="play" />
            Watch a run
          </FloodLink>
        </div>
      </div>
    </section>
  );
}
