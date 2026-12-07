import type { NextRequest } from "next/server";
import { ApiError, parseBody, route } from "@/lib/http";
import { SignupSchema } from "@/lib/rcs/validation";
import { signup } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest) => {
  if (process.env.RCS_SIGNUP === "closed") throw new ApiError(403, "signup_closed");
  return rjson(await signup(await parseBody(req, SignupSchema)), 201);
});
