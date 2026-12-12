// The Lumeo bio film (BioFilm.tsx). Render with the site config.
// Without the GPU chapter (ships now):
// npx remotion render src/index-bio-film.tsx LumeoBioFilm ../brand/video/lumeo-bio-no-gpu.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
// With it, once a real partner job is on the Idlex Explorer: put its output image in public/bio/, write its facts to
// ../brand/x/bio/gpu-job.json as {"job": {id, date, model, upscale, seconds, node, image: "bio/<file>", explorer}},
// run `node scripts/bio-music.mjs 19`, then:
// npx remotion render src/index-bio-film.tsx LumeoBioFilm ../brand/video/lumeo-bio.mp4 --props=../brand/x/bio/gpu-job.json --codec h264 --crf 18 --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { BIO_FPS, LumeoBioFilm, bioFrames, type BioProps } from "./BioFilm";

const Root: React.FC = () => (
  <Composition id="LumeoBioFilm" component={LumeoBioFilm} defaultProps={{ job: null } as BioProps} durationInFrames={bioFrames(null)} fps={BIO_FPS} width={1920} height={1080}
    calculateMetadata={({ props }) => ({ durationInFrames: bioFrames(props.job) })} />
);

registerRoot(Root);
