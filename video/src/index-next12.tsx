// Twelve films for the posts after 17 Dec 2026, each in its own look (src/NextFilms.tsx). Posts in brand/x/next-12/posts.md.
// npx remotion render src/index-next12.tsx <FirstPaid|SevenLooks|GatherFilm|XHeaders|LibraryFilm|MostCopied|CopiedBot|TellTeam|BigNumber|TemplatesFilm|KitsFilm|WeekFilm> ../brand/x/next-12/<n>.mp4 --codec h264 --crf 17 --gl=angle --config=remotion.site.config.js
import React from "react";
import { Composition, registerRoot } from "remotion";
import { NEXT } from "./NextFilms";

registerRoot(() => <>{Object.entries(NEXT).map(([id, { film, frames }]) => <Composition key={id} id={id} component={film} durationInFrames={frames} fps={60} width={1920} height={1080} />)}</>);
