import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as K from "@/lib/atlas/core";

/**
 * §6–§12 constructed countermodels. Deterministic: no seeds. Experiment Q is a classical simulation of a
 * density matrix; nothing here ran on a quantum processor (execution: "classical_simulation").
 */
export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({
    execution: K.EXECUTION, quantum: K.experimentQ(), table3: K.TABLE3,
    p: K.experimentP(), table5: K.TABLE5_BOOK, table6: K.TABLE6_BOOK,
    t: K.experimentT(), table7: K.TABLE7_BOOK, e: K.experimentE(), table8: K.TABLE8_BOOK,
    b: K.experimentB(), s: K.experimentS(), remote: K.remoteDelay(), rdt: K.rdtWitness(), rdtBook: K.RDT_BOOK,
    dataKind: "constructed",
  });
});
