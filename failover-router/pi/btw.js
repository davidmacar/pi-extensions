import { installFailoverRouter } from "./index.js";

/** Contextual Pi-BTW child entrypoint; the primary session owns background work. */
export default function btwFailoverRouter(pi) {
  installFailoverRouter(pi, "btw");
}
