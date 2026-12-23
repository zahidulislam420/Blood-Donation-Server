import "../types/express";
import { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { connectToDatabase } from "../config/database";
import { getClientUrls } from "../utils/clientUrls";

const loadJose = () => import("jose");
type JoseModule = Awaited<ReturnType<typeof loadJose>>;
type RemoteJwks = ReturnType<JoseModule["createRemoteJWKSet"]>;

let joseModule: ReturnType<typeof loadJose> | undefined;
const jwksByClientUrl = new Map<string, Promise<RemoteJwks>>();

function getJwks(clientUrl: string): Promise<RemoteJwks> {
  let jwks = jwksByClientUrl.get(clientUrl);
  if (!jwks) {
    jwks = (joseModule ??= loadJose()).then((jose) =>
      jose.createRemoteJWKSet(new URL(`${clientUrl}/api/auth/jwks`)),
    );
    jwksByClientUrl.set(clientUrl, jwks);
  }
  return jwks;
}

function unauthorized(res: Response) {
  return res.status(401).json({ message: "Unauthorized" });
}

export async function verifyJWT(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authorization = req.get("authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    unauthorized(res);
    return;
  }

  const clientUrls = getClientUrls();
  if (clientUrls.length === 0) {
    next(new Error("CLIENT_URL is not configured"));
    return;
  }

  let payload;
  try {
    const jose = await (joseModule ??= loadJose());
    for (const clientUrl of clientUrls) {
      try {
        ({ payload } = await jose.jwtVerify(match[1], await getJwks(clientUrl), {
          issuer: clientUrl,
          audience: clientUrl,
        }));
        break;
      } catch {
        continue;
      }
    }
  } catch {
    unauthorized(res);
    return;
  }

  if (!payload || typeof payload.email !== "string") {
    unauthorized(res);
    return;
  }

  const database = await connectToDatabase();
  const user = await database.collection("user").findOne({
    email: payload.email,
  });

  if (
    !user ||
    !(user._id instanceof ObjectId) ||
    typeof user.email !== "string" ||
    typeof user.name !== "string" ||
    typeof user.role !== "string" ||
    typeof user.status !== "string"
  ) {
    unauthorized(res);
    return;
  }

  req.user = {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
  };
  next();
}
