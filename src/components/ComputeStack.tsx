import { siHuggingface, siNvidia, siPytorch } from "simple-icons";

/**
 * "Compute and models": what Lumeo's GPU jobs actually run on. Background jobs go to GpuNode (src/lib/gpunode.ts); GpuNode
 * nodes run Stability AI's open SDXL and SD 1.5 weights from Hugging Face with PyTorch on NVIDIA GPUs (GpuNode
 * node/python/image_worker.py). Marks: the GpuNode mark from GpuNode's own brand component, Stability AI from LobeHub
 * Icons (MIT), the others from Simple Icons (CC0). Shown monochrome, only to name the tools.
 */

/** GpuNode mark: four capsule petals around a core (geometry from GpuNode src/components/brand.tsx). */
function capsule(deg: number) {
  const r = 11;
  const rad = (deg * Math.PI) / 180;
  const rot = (x: number, y: number) => [50 + (x - 50) * Math.cos(rad) - (y - 50) * Math.sin(rad), 50 + (x - 50) * Math.sin(rad) + (y - 50) * Math.cos(rad)];
  const [ax, ay] = rot(50, 12);
  const [bx, by] = rot(50, 20);
  const len = Math.hypot(bx - ax, by - ay);
  const nx = (-(by - ay) / len) * r, ny = ((bx - ax) / len) * r;
  const f = (n: number) => n.toFixed(3);
  return `M${f(ax + nx)} ${f(ay + ny)}L${f(bx + nx)} ${f(by + ny)}A${r} ${r} 0 0 0 ${f(bx - nx)} ${f(by - ny)}L${f(ax - nx)} ${f(ay - ny)}A${r} ${r} 0 0 0 ${f(ax + nx)} ${f(ay + ny)}Z`;
}
const GPUNODE_PATH = [45, 135, 225, 315].map(capsule).join("") + "M61 50A11 11 0 1 1 39 50A11 11 0 1 1 61 50Z";

/** Stability AI mark (LobeHub Icons, MIT). */
const STABILITY_PATHS = [
  "M7.223 21c4.252 0 7.018-2.22 7.018-5.56 0-2.59-1.682-4.236-4.69-4.918l-1.93-.571c-1.694-.375-2.683-.825-2.45-1.975.194-.957.773-1.497 2.122-1.497 4.285 0 5.873 1.497 5.873 1.497v-3.6S11.62 3 7.293 3C3.213 3 1 5.07 1 8.273c0 2.59 1.534 4.097 4.645 4.812l.334.083c.473.144 1.112.335 1.916.572 1.59.375 1.999.773 1.999 1.966 0 1.09-1.15 1.71-2.67 1.71C2.841 17.416 1 15.231 1 15.231v3.989S2.152 21 7.223 21z",
  "M20.374 20.73c1.505 0 2.626-1.073 2.626-2.526 0-1.484-1.089-2.526-2.626-2.526-1.505 0-2.594 1.042-2.594 2.526 0 1.484 1.089 2.526 2.594 2.526z",
];

const STACK: { name: string; role: string; viewBox: string; paths: string[] }[] = [
  { name: "GpuNode", role: "GPU compute network", viewBox: "0 0 100 100", paths: [GPUNODE_PATH] },
  { name: "Stability AI", role: "SDXL and SD 1.5 models", viewBox: "0 0 24 24", paths: STABILITY_PATHS },
  { name: siHuggingface.title, role: "Open model weights", viewBox: "0 0 24 24", paths: [siHuggingface.path] },
  { name: siPytorch.title, role: "Image runtime on nodes", viewBox: "0 0 24 24", paths: [siPytorch.path] },
  { name: siNvidia.title, role: "Node GPUs, CUDA", viewBox: "0 0 24 24", paths: [siNvidia.path] },
];

export default function ComputeStack() {
  return (
    <section aria-labelledby="stack-title" className="mx-auto max-w-6xl px-6 py-16">
      <p id="stack-title" className="text-center font-mono text-xs tracking-wider text-muted-foreground uppercase">Compute and models</p>
      <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {STACK.map((s) => (
          <li key={s.name} className="group flex flex-col items-center gap-2 text-center">
            <svg viewBox={s.viewBox} role="img" aria-label={s.name} className="size-8 fill-neutral-400 transition-colors group-hover:fill-neutral-900">
              {s.paths.map((d, i) => <path key={i} d={d} fillRule="evenodd" />)}
            </svg>
            <span className="text-[15px] font-semibold tracking-tight text-neutral-500 transition-colors group-hover:text-neutral-900">{s.name}</span>
            <span className="text-xs text-muted-foreground">{s.role}</span>
          </li>
        ))}
      </ul>
      <p className="mx-auto mt-8 max-w-2xl text-center text-xs text-muted-foreground">
        Lumeo&apos;s background jobs are built to run on GpuNode, an idle-GPU network whose nodes run open Stable Diffusion models. This compute layer is in development and not live yet. Naming a company here is not a partnership or an endorsement.
      </p>
    </section>
  );
}
