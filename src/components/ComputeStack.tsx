import { siHuggingface, siNvidia, siPytorch } from "simple-icons";

/**
 * "Models and runtime": the open tools Lumeo's background jobs are built around: Stability AI's open SDXL and SD 1.5
 * weights from Hugging Face, run with PyTorch on NVIDIA GPUs. The compute provider is deliberately not named on the
 * site. Marks: Stability AI from LobeHub Icons (MIT), the others from Simple Icons (CC0). Shown monochrome, only to
 * name the tools.
 */

/** Stability AI mark (LobeHub Icons, MIT). */
const STABILITY_PATHS = [
  "M7.223 21c4.252 0 7.018-2.22 7.018-5.56 0-2.59-1.682-4.236-4.69-4.918l-1.930-.571c-1.694-.375-2.683-.825-2.45-1.975.194-.957.773-1.497 2.122-1.497 4.285 0 5.873 1.497 5.873 1.497v-3.6S11.62 3 7.293 3C3.213 3 1 5.07 1 8.273c0 2.59 1.534 4.097 4.645 4.812l.334.083c.473.144 1.112.335 1.916.572 1.59.375 1.999.773 1.999 1.966 0 1.09-1.15 1.71-2.67 1.71C2.841 17.416 1 15.231 1 15.231v3.989S2.152 21 7.223 21z",
  "M20.374 20.73c1.505 0 2.626-1.073 2.626-2.526 0-1.484-1.089-2.526-2.626-2.526-1.505 0-2.594 1.042-2.594 2.526 0 1.484 1.089 2.526 2.594 2.526z",
];

const STACK: { name: string; role: string; paths: string[] }[] = [
  { name: "Stability AI", role: "SDXL and SD 1.5 models", paths: STABILITY_PATHS },
  { name: siHuggingface.title, role: "Open model weights", paths: [siHuggingface.path] },
  { name: siPytorch.title, role: "Image runtime", paths: [siPytorch.path] },
  { name: siNvidia.title, role: "GPUs, CUDA", paths: [siNvidia.path] },
];

export default function ComputeStack() {
  return (
    <section aria-labelledby="stack-title" className="mx-auto max-w-5xl px-6 py-16">
      <p id="stack-title" className="text-center font-mono text-xs tracking-wider text-muted-foreground uppercase">Models and runtime</p>
      <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
        {STACK.map((s) => (
          <li key={s.name} className="group flex flex-col items-center gap-2 rounded-2xl p-3 text-center transition duration-300 hover:bg-white/[0.04]">
            <svg viewBox="0 0 24 24" role="img" aria-label={s.name} className="size-8 fill-white/45 transition duration-300 group-hover:fill-white group-hover:drop-shadow-[0_0_14px_rgba(255,107,53,0.55)] motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:scale-110">
              {s.paths.map((d, i) => <path key={i} d={d} fillRule="evenodd" />)}
            </svg>
            <span className="text-[15px] font-semibold tracking-tight text-muted-foreground transition-colors group-hover:text-white">{s.name}</span>
            <span className="text-xs text-muted-foreground">{s.role}</span>
          </li>
        ))}
      </ul>
      <p className="mx-auto mt-8 max-w-2xl text-center text-xs text-muted-foreground">
        Lumeo&apos;s backgrounds are built to come from open Stable Diffusion models running on idle GPUs in a decentralized network. This part is in development and not live yet. Naming a company here is not a partnership or an endorsement.
      </p>
    </section>
  );
}
