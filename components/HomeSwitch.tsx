"use client";
import Workspace from "./workspace/Workspace";
import PlaybookEditor from "./PlaybookEditor";
import { SINGLE_PAGE, useView } from "./NavLink";

/** In the one-page build, "/" shows either view based on the URL hash. */
export default function HomeSwitch() {
  const view = useView();
  if (SINGLE_PAGE && view === "playbooks") return <PlaybookEditor />;
  return <Workspace />;
}
