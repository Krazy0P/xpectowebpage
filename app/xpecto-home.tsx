"use client";

import { useEffect, useRef, useState } from "react";

// Deterministic PRNG so server and client render identical fog.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A black cloud bank pulls away along a diagonal.
 *
 * All fog banks live inside one wrapper that is rotated by ANGLE degrees around
 * the centre of the screen, so "along the strip" is the diagonal travel
 * direction and each bank's leading edge is slanted. Every size is in vmax so
 * the geometry works the same on landscape and portrait screens.
 *
 * A bank is a strip (LAYER_WIDTH x LAYER_HEIGHT vmax) of overlapping, feathered
 * black ellipses. Its opaque core covers the screen at rest; the cloud bank
 * moves off the bottom-right to reveal the white page.
 */
const ANGLE = 35; // deg, clockwise: +x axis points down and to the right
const LAYER_WIDTH = 260; // vmax, along the travel direction
const LAYER_HEIGHT = 130; // vmax, across it
const REST_U = 185; // strip position that sits on the screen centre while covering
const END_X = 240; // vmax: trailing wisps safely off the bottom-right

type Blob = {
  left: number; // % of strip width
  top: number; // % of strip height
  width: number; // vmax
  height: number; // vmax
  opacity: number;
  solid?: boolean;
};

const shades = ["0, 0, 0"];

const pct = (u: number) => round((u / LAYER_WIDTH) * 100);

const fogLayers = shades.map((rgb, layerIndex) => {
  const rand = mulberry32(31 + (layerIndex + 1) * 7777);
  const blobs: Blob[] = [];

  // Opaque cores so the bank has no holes while it covers the screen.
  [140, 180, 220].forEach((u) => {
    blobs.push({
      left: pct(u + (rand() - 0.5) * 8),
      top: round(50 + (rand() - 0.5) * 6),
      width: round(76 + rand() * 10),
      height: 120,
      opacity: 1,
      solid: true,
    });
  });

  // Billowing body: five rows of big overlapping puffs.
  const rows = [12, 32, 50, 68, 88];
  for (let i = 0; i < 25; i++) {
    const u = 110 + (i / 24) * 125 + (rand() - 0.5) * 12;
    blobs.push({
      left: pct(u),
      top: round(rows[i % 5] + (rand() - 0.5) * 10),
      width: round(50 + rand() * 45),
      height: round(38 + rand() * 24),
      opacity: round(0.7 + rand() * 0.3),
    });
  }

  // Long thin wisps drifting through the body.
  for (let i = 0; i < 8; i++) {
    blobs.push({
      left: pct(120 + rand() * 130),
      top: round(10 + rand() * 80),
      width: round(70 + rand() * 40),
      height: round(8 + rand() * 8),
      opacity: round(0.4 + rand() * 0.4),
    });
  }

  // Patchy trailing tail.
  for (let i = 0; i < 8; i++) {
    blobs.push({
      left: pct(20 + rand() * 90),
      top: round(10 + rand() * 80),
      width: round(36 + rand() * 24),
      height: round(30 + rand() * 20),
      opacity: round(0.3 + rand() * 0.35),
    });
  }

  return { rgb, blobs };
});

export default function XpectoHome() {
  const [introVisible, setIntroVisible] = useState(true);
  const introRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLHeadingElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // With reduced motion the intro is hidden by the `motion-reduce:hidden` class.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const wordmark = wordmarkRef.current;
    const status = statusRef.current;
    const progressTrack = progressTrackRef.current;
    const progress = progressRef.current;
    const intro = introRef.current;
    if (!wordmark || !status || !progressTrack || !progress || !intro) return;

    const layers = Array.from(intro.querySelectorAll<HTMLElement>(".fog-layer"));

    const rollOutAt = 3800; // bank starts sweeping out to the bottom right
    const rollOutGap = 180;
    const rollOutDur = 1900;
    const brandFadeAt = rollOutAt;

    const ease = {
      outExpo: "cubic-bezier(0.16, 1, 0.3, 1)",
      inOutSine: "cubic-bezier(0.37, 0, 0.63, 1)",
      inQuad: "cubic-bezier(0.11, 0, 0.5, 0)",
    };

    const animations: Animation[] = [];
    const play = (
      el: Element,
      keyframes: Keyframe[],
      delay: number,
      duration: number,
      easing: string,
      fill: FillMode,
    ) => {
      const animation = el.animate(keyframes, { delay, duration, easing, fill });
      animations.push(animation);
      return animation;
    };

    // 1. Show the wordmark on the black loading screen.
    play(wordmark, [
      { opacity: 0, transform: "scale(0.86)" },
      { opacity: 1, transform: "scale(1)" },
    ], 150, 850, ease.outExpo, "both");

    play(progress, [
      { transform: "scaleX(0)" },
      { transform: "scaleX(1)" },
    ], 450, 1100, ease.inOutSine, "both");

    [wordmark, status, progressTrack].forEach((el) =>
      play(el, [
        { opacity: 1, transform: "translateY(0px)" },
        { opacity: 0, transform: "translateY(-18px)" },
      ], brandFadeAt, 350, ease.inQuad, "forwards"),
    );

    // 2. The black cloud bank pulls away to reveal the white page.
    const leaving = layers
      .map((layer, index) => ({ layer, index }))
      .reverse()
      .map(({ layer, index }, order) =>
        play(layer, [
          { transform: "translate(0vmax, 0vmax)" },
          { transform: `translate(${END_X}vmax, ${index % 2 ? 3 : -3}vmax)` },
        ], rollOutAt + order * rollOutGap, rollOutDur, ease.inOutSine, "forwards"),
      );

    // Remove the overlay once every bank has gone.
    Promise.all(leaving.map((animation) => animation.finished))
      .then(() => setIntroVisible(false))
      .catch(() => {});

    return () => {
      animations.forEach((animation) => animation.cancel());
    };
  }, []);

  return (
    <main aria-label="Xpecto" className="relative min-h-screen overflow-hidden bg-white">
      {introVisible && (
        <div
          ref={introRef}
          className="fixed inset-0 z-50 overflow-hidden bg-transparent motion-reduce:hidden"
        >
          {/* Rotated frame centred on the screen; its x axis is the travel direction. */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0"
            style={{ transform: `rotate(${ANGLE}deg)` }}
            aria-hidden="true"
          >
            {fogLayers.map((layer, layerIndex) => (
              <div
                key={layerIndex}
                className="fog-layer absolute will-change-transform"
                style={{
                  left: `${-REST_U}vmax`,
                  top: `${-LAYER_HEIGHT / 2}vmax`,
                  width: `${LAYER_WIDTH}vmax`,
                  height: `${LAYER_HEIGHT}vmax`,
                  transform: "translate(0vmax, 0vmax)",
                }}
              >
                {layer.blobs.map((blob, blobIndex) => (
                  <div
                    key={blobIndex}
                    className="absolute"
                    style={{
                      left: `${blob.left}%`,
                      top: `${blob.top}%`,
                      width: `${blob.width}vmax`,
                      height: `${blob.height}vmax`,
                      opacity: blob.opacity,
                      transform: "translate(-50%, -50%)",
                      background: blob.solid
                        ? `radial-gradient(ellipse closest-side, rgb(${layer.rgb}) 0%, rgb(${layer.rgb}) 70%, rgba(${layer.rgb}, 0) 100%)`
                        : `radial-gradient(ellipse closest-side, rgba(${layer.rgb}, 0.95) 0%, rgba(${layer.rgb}, 0.6) 45%, rgba(${layer.rgb}, 0) 100%)`,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>

          <div className="absolute inset-0 grid place-items-center">
            <div className="relative z-10 text-center">
              <h2
                ref={wordmarkRef}
                className="text-6xl font-black tracking-[-0.08em] text-white opacity-0 sm:text-8xl"
              >
                Xpecto
              </h2>
              <div
                ref={statusRef}
                className="mt-7 text-[10px] font-medium uppercase tracking-[0.42em] text-white/60"
              />
              <div
                ref={progressTrackRef}
                className="mx-auto mt-5 h-px w-40 overflow-hidden bg-white/20"
              >
                <div ref={progressRef} className="h-full origin-left bg-violet-300" />
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}