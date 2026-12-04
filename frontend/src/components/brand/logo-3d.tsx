import { Logo } from "./logo";

/** Slices behind the face; together they make the extruded sides. */
const LAYERS = 18;
/** Total depth as a share of the logo's width (the Blender model: 30 cm on a 9.42 m mark). */
const DEPTH_CQW = 3.2;

/**
 * The UNZUR mark with real depth: copies of the same SVG stacked behind the face
 * in 3D space, shading from the face colour into the hero blue towards the back.
 * Every copy keeps the logo's data hooks, so the hero's blink, glance and tilt
 * drive the whole solid. The slices carry `data-depth`: the hero fades them out
 * before diving into the eye, so only one SVG is scaled up. Parents keep `preserve-3d`.
 */
export function Logo3D({ className = "" }: { className?: string }) {
  return (
    <div className={`relative [container-type:inline-size] [transform-style:preserve-3d] ${className}`}>
      {Array.from({ length: LAYERS }, (_, i) => LAYERS - i).map((k) => {
        const shade = 72 - Math.round((k / LAYERS) * 26); // 72% face colour near the front, 46% at the back
        return (
          <div
            key={k}
            aria-hidden
            data-depth
            className="absolute inset-0"
            style={{
              transform: `translateZ(calc(${(-DEPTH_CQW * k) / LAYERS} * 1cqw))`,
              color: `color-mix(in srgb, var(--color-mark) ${shade}%, #1236d9)`,
            }}
          >
            <Logo className="block h-auto w-full" />
          </div>
        );
      })}
      <Logo className="relative block h-auto w-full text-mark" />
    </div>
  );
}
