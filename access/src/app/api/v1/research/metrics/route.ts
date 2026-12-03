import { json, route } from "@/lib/http";
import { metrics, syntheticCases } from "@/lib/research/synthetic";
import { surveyAggregate } from "@/lib/repo/public-inputs";

export const GET = route(async () =>
  json({ synthetic: { dataKind: "synthetic", ...metrics(syntheticCases()) }, survey: { dataKind: "real", ...(await surveyAggregate()) } }),
);
