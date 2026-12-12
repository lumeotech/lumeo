import React from "react";
import { registerRoot, Still } from "remotion";
import { StudyChecks, StudyFormats } from "./StyleStudy";

const Root: React.FC = () => (
  <>
    <Still id="StudyChecks" component={StudyChecks} width={1920} height={1080} />
    <Still id="StudyFormats" component={StudyFormats} width={1920} height={1080} />
  </>
);

registerRoot(Root);
