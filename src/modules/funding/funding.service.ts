import { randomInt } from "node:crypto";
import {
  Document,
  MongoServerError,
  OptionalId,
  ObjectId,
} from "mongodb";
import axios from "axios";
import { connectToDatabase } from "../../config/database";

export type PaymentStatus = "pending" | "paid" | "failed" | "canceled";

export type PaymentDocument = Document & {
  _id: ObjectId;
  tranId: string;
  userName: string;
  userEmail: string;
  amount: number;
  status: PaymentStatus;
  createdAt: Date;
};

export type FundingDocument = Document & {
  _id: ObjectId;
  userName: string;
  userEmail: string;
  amount: number;
  currency: "BDT";
  tranId: string;
  createdAt: Date;
};

let indexesPromise: Promise<void> | null = null;

async function ensureIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = connectToDatabase()
      .then(async (database) => {
        await Promise.all([
          database.collection<PaymentDocument>("payments").createIndex(
            { tranId: 1 },
            { unique: true, sparse: true },
          ),
          database.collection<FundingDocument>("funding").createIndex(
            { tranId: 1 },
            { unique: true, sparse: true },
          ),
        ]);
      })
      .catch((error: unknown) => {
        indexesPromise = null;
        throw error;
      });
  }
  await indexesPromise;
}

function getSslCommerzBaseUrl(): string {
  return process.env.SSLCOMMERZ_IS_LIVE === "true"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

function getStoreCredentials(): { storeId: string; storePassword: string } {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  if (!storeId || !storePassword) {
    throw new Error("SSLCommerz is not configured");
  }
  return { storeId, storePassword };
}

function getServerUrl(): string {
  const serverUrl = process.env.SERVER_URL;
  if (!serverUrl) throw new Error("SERVER_URL is not configured");
  return serverUrl.replace(/\/+$/, "");
}

function generateTranId(): string {
  return `LD${Date.now()}${randomInt(0, 1_000_000_000)
    .toString()
    .padStart(9, "0")}`;
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === 11000;
}

function getPaymentsCollection() {
  return connectToDatabase().then((database) =>
    database.collection<PaymentDocument>("payments"),
  );
}

function getFundingCollection() {
  return connectToDatabase().then((database) =>
    database.collection<FundingDocument>("funding"),
  );
}

export async function createPendingPayment(
  userName: string,
  userEmail: string,
  amount: number,
): Promise<PaymentDocument> {
  await ensureIndexes();
  const payments = await getPaymentsCollection();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const payment = {
      tranId: generateTranId(),
      userName,
      userEmail,
      amount,
      status: "pending" as const,
      createdAt: new Date(),
    };

    try {
      const result = await payments.insertOne(
        payment as OptionalId<PaymentDocument>,
      );
      return { ...payment, _id: result.insertedId };
    } catch (error: unknown) {
      if (!isDuplicateKeyError(error) || attempt === 2) throw error;
    }
  }

  throw new Error("Could not create a unique payment transaction");
}

export async function createPaymentSession(
  payment: PaymentDocument,
): Promise<string | null> {
  const { storeId, storePassword } = getStoreCredentials();
  const serverUrl = getServerUrl();
  const form = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: String(payment.amount),
    currency: "BDT",
    tran_id: payment.tranId,
    success_url: `${serverUrl}/api/funding/success`,
    fail_url: `${serverUrl}/api/funding/fail`,
    cancel_url: `${serverUrl}/api/funding/cancel`,
    cus_name: payment.userName,
    cus_email: payment.userEmail,
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    cus_phone: "01700000000",
    shipping_method: "NO",
    product_name: "Donation to LifeDrop",
    product_category: "Donation",
    product_profile: "general",
  });
  const response = await axios.post(
    `${getSslCommerzBaseUrl()}/gwprocess/v4/api.php`,
    form.toString(),
    {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    },
  );

  const responseData: unknown = response.data;
  if (
    typeof responseData !== "object" ||
    responseData === null ||
    !("status" in responseData) ||
    responseData.status !== "SUCCESS" ||
    !("GatewayPageURL" in responseData) ||
    typeof responseData.GatewayPageURL !== "string" ||
    responseData.GatewayPageURL.length === 0
  ) {
    return null;
  }
  return responseData.GatewayPageURL;
}

export async function validatePayment(
  payment: PaymentDocument,
  validationId: string,
): Promise<boolean> {
  const { storeId, storePassword } = getStoreCredentials();
  const response = await axios.get(
    `${getSslCommerzBaseUrl()}/validator/api/validationserverAPI.php`,
    {
      params: {
        val_id: validationId,
        store_id: storeId,
        store_passwd: storePassword,
        format: "json",
      },
    },
  );
  const responseData: unknown = response.data;
  if (typeof responseData !== "object" || responseData === null) return false;
  const result = responseData as Record<string, unknown>;
  return (
    (result.status === "VALID" || result.status === "VALIDATED") &&
    result.tran_id === payment.tranId &&
    Number(result.amount) === payment.amount
  );
}

export async function getPaymentByTranId(
  tranId: string,
): Promise<PaymentDocument | null> {
  await ensureIndexes();
  const payments = await getPaymentsCollection();
  return payments.findOne({ tranId });
}

export async function markPaymentStatus(
  tranId: string,
  status: "failed" | "canceled",
): Promise<void> {
  await ensureIndexes();
  const payments = await getPaymentsCollection();
  await payments.updateOne(
    { tranId, status: "pending" },
    { $set: { status } },
  );
}

export async function markPaymentPaidAndCreateFunding(
  payment: PaymentDocument,
): Promise<boolean> {
  await ensureIndexes();
  const payments = await getPaymentsCollection();
  const update = await payments.updateOne(
    { _id: payment._id, status: "pending" },
    { $set: { status: "paid" } },
  );

  if (update.matchedCount === 0) {
    const currentPayment = await payments.findOne({ _id: payment._id });
    return currentPayment?.status === "paid";
  }

  const funding = await getFundingCollection();
  try {
    await funding.insertOne({
      userName: payment.userName,
      userEmail: payment.userEmail,
      amount: payment.amount,
      currency: "BDT",
      tranId: payment.tranId,
      createdAt: new Date(),
    } as OptionalId<FundingDocument>);
  } catch (error: unknown) {
    if (!isDuplicateKeyError(error)) throw error;
  }
  return true;
}

export async function listFunding(
  page: number,
  limit: number,
): Promise<{
  data: Pick<FundingDocument, "_id" | "userName" | "amount" | "createdAt">[];
  total: number;
  page: number;
  limit: number;
}> {
  await ensureIndexes();
  const funding = await getFundingCollection();
  const [data, total] = await Promise.all([
    funding
      .find(
        {},
        {
          projection: {
            _id: 1,
            userName: 1,
            amount: 1,
            createdAt: 1,
          },
        },
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    funding.countDocuments(),
  ]);
  return { data, total, page, limit };
}
