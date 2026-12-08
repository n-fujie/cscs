import type { NextRequest } from "next/server";
import { ApiError, parseBody, route } from "@/lib/http";
import { SignupSchema } from "@/lib/rcs/validation";
import { signup } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";
import { clientKey, rateLimit, signupMode } from "@/lib/rcs/security";

export const POST = route(async (req: NextRequest) => {
  const mode = signupMode();
  if (mode === "closed") throw new ApiError(403, "signup_closed");
  await rateLimit("signup", await clientKey(req));
  return rjson(await signup(await parseBody(req, SignupSchema), mode), 201);
});
