import { Request, Response } from "express";
import axios from "axios";
import {
  createPaymentSession,
  createPendingPayment,
  getPaymentByTranId,
  listFunding,
  markPaymentPaidAndCreateFunding,
  markPaymentStatus,
  PaymentStatus,
  validatePayment,
} from "./funding.service";
import { getClientUrls } from "../../utils/clientUrls";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePageValue(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function getClientUrl(): string {
  const clientUrl = getClientUrls()[0];
  if (!clientUrl) throw new Error("CLIENT_URL is not configured");
  return clientUrl.replace(/\/+$/, "");
}

function redirectToPaymentResult(
  res: Response,
  payment: "success" | "failed" | "canceled",
): void {
  res.redirect(302, `${getClientUrl()}/funding?payment=${payment}`);
}

function getTranId(body: unknown): string | null {
  if (!isRecord(body) || typeof body.tran_id !== "string") return null;
  const tranId = body.tran_id.trim();
  return tranId.length > 0 ? tranId : null;
}

export async function checkout(req: Request, res: Response): Promise<void> {
  if (!isRecord(req.body) || Object.keys(req.body).length !== 1 || !("amount" in req.body)) {
    res.status(400).json({ message: "Request body must contain only amount" });
    return;
  }
  const amount = req.body.amount;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 10 || amount > 100000) {
    res.status(400).json({ message: "amount must be a number between 10 and 100000" });
    return;
  }

  const payment = await createPendingPayment(
    req.user!.name,
    req.user!.email,
    amount,
  );

  let gatewayUrl: string | null;
  try {
    gatewayUrl = await createPaymentSession(payment);
  } catch (error: unknown) {
    if (!axios.isAxiosError(error)) throw error;
    await markPaymentStatus(payment.tranId, "failed");
    res.status(502).json({ message: "Could not start the payment" });
    return;
  }

  if (!gatewayUrl) {
    await markPaymentStatus(payment.tranId, "failed");
    res.status(502).json({ message: "Could not start the payment" });
    return;
  }
  res.json({ url: gatewayUrl });
}

export async function paymentSuccess(
  req: Request,
  res: Response,
): Promise<void> {
  const tranId = getTranId(req.body);
  if (!tranId || !isRecord(req.body) || typeof req.body.val_id !== "string" || !req.body.val_id.trim()) {
    res.status(400).json({ message: "tran_id and val_id are required" });
    return;
  }

  const payment = await getPaymentByTranId(tranId);
  if (!payment) {
    redirectToPaymentResult(res, "failed");
    return;
  }
  if (payment.status === "paid") {
    redirectToPaymentResult(res, "success");
    return;
  }
  if (payment.status !== "pending") {
    redirectToPaymentResult(res, "failed");
    return;
  }

  let isValid: boolean;
  try {
    isValid = await validatePayment(payment, req.body.val_id.trim());
  } catch (error: unknown) {
    if (!axios.isAxiosError(error)) throw error;
    res.status(502).json({ message: "Could not validate payment" });
    return;
  }

  if (!isValid) {
    await markPaymentStatus(payment.tranId, "failed");
    redirectToPaymentResult(res, "failed");
    return;
  }

  const markedPaid = await markPaymentPaidAndCreateFunding(payment);
  redirectToPaymentResult(res, markedPaid ? "success" : "failed");
}

async function paymentFailure(
  req: Request,
  res: Response,
  status: Extract<PaymentStatus, "failed" | "canceled">,
): Promise<void> {
  const tranId = getTranId(req.body);
  if (!tranId) {
    res.status(400).json({ message: "tran_id is required" });
    return;
  }
  await markPaymentStatus(tranId, status);
  redirectToPaymentResult(res, status === "canceled" ? "canceled" : "failed");
}

export async function paymentFail(
  req: Request,
  res: Response,
): Promise<void> {
  await paymentFailure(req, res, "failed");
}

export async function paymentCancel(
  req: Request,
  res: Response,
): Promise<void> {
  await paymentFailure(req, res, "canceled");
}

export async function getFunding(req: Request, res: Response): Promise<void> {
  const page = parsePageValue(req.query.page, 1);
  const limit = parsePageValue(req.query.limit, 10);
  if (page === null) {
    res.status(400).json({ message: "page must be a positive integer" });
    return;
  }
  if (limit === null || limit > 100) {
    res.status(400).json({
      message: "limit must be a positive integer no greater than 100",
    });
    return;
  }
  res.json(await listFunding(page, limit));
}
