// The Lab workbook: original practice builds, grouped by topic, one per university-style lab.
// Each unit points at the session that teaches it. Units live in labs-a.js and labs-b.js; this file joins them.
import { UNITS as A } from "./labs-a.js";
import { UNITS as B } from "./labs-b.js";

export const LABS = [...A, ...B];
