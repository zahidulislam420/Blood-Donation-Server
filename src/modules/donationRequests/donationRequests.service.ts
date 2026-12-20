import { Document, Filter, ObjectId, OptionalId } from "mongodb";
import { connectToDatabase } from "../../config/database";

export type DonationRequestStatus =
  | "pending"
  | "inprogress"
  | "done"
  | "canceled";

export const donationRequestStatuses: DonationRequestStatus[] = [
  "pending",
  "inprogress",
  "done",
  "canceled",
];

export const bloodGroups = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export type DonationRequestFields = {
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: (typeof bloodGroups)[number];
  donationDate: string;
  donationTime: string;
  requestMessage: string;
};

export type DonationRequestDocument = Document & {
  _id: ObjectId;
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  status: DonationRequestStatus;
  donorName: string;
  donorEmail: string;
  createdAt: Date;
  updatedAt: Date;
};

export type DonationRequestResponse = Omit<DonationRequestDocument, "_id"> & {
  id: string;
};

function toDonationRequest(
  request: DonationRequestDocument,
): DonationRequestResponse {
  const { _id, ...fields } = request;
  return { id: _id.toString(), ...fields };
}

function getCollection() {
  return connectToDatabase().then((database) =>
    database.collection<DonationRequestDocument>("donationRequests"),
  );
}

export async function createDonationRequest(
  fields: DonationRequestFields,
  requesterName: string,
  requesterEmail: string,
): Promise<DonationRequestResponse> {
  const requests = await getCollection();
  const now = new Date();
  const document = {
    ...fields,
    requesterName,
    requesterEmail,
    status: "pending" as const,
    donorName: "",
    donorEmail: "",
    createdAt: now,
    updatedAt: now,
  };
  const result = await requests.insertOne(
    document as OptionalId<DonationRequestDocument>,
  );
  return {
    id: result.insertedId.toString(),
    ...document,
  };
}

export async function getDonationRequest(
  id: string,
): Promise<DonationRequestResponse | null> {
  const requests = await getCollection();
  const request = await requests.findOne({ _id: new ObjectId(id) });
  return request ? toDonationRequest(request) : null;
}

export async function listDonationRequests(
  page: number,
  limit: number,
  status?: DonationRequestStatus,
  requesterEmail?: string,
): Promise<{
  data: DonationRequestResponse[];
  total: number;
  page: number;
  limit: number;
}> {
  const requests = await getCollection();
  const filter: Filter<DonationRequestDocument> = {};
  if (status) filter.status = status;
  if (requesterEmail) filter.requesterEmail = requesterEmail;

  const [results, total] = await Promise.all([
    requests
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    requests.countDocuments(filter),
  ]);

  return {
    data: results.map(toDonationRequest),
    total,
    page,
    limit,
  };
}

export async function updateDonationRequest(
  id: string,
  updates: Partial<DonationRequestFields>,
): Promise<DonationRequestResponse | null> {
  const requests = await getCollection();
  const result = await requests.updateOne(
    { _id: new ObjectId(id) },
    { $set: { ...updates, updatedAt: new Date() } },
  );
  if (result.matchedCount === 0) return null;
  return getDonationRequest(id);
}

export async function updateDonationRequestStatus(
  id: string,
  expectedStatus: DonationRequestStatus,
  status: DonationRequestStatus,
): Promise<boolean> {
  const requests = await getCollection();
  const result = await requests.updateOne(
    { _id: new ObjectId(id), status: expectedStatus },
    { $set: { status, updatedAt: new Date() } },
  );
  return result.matchedCount > 0;
}

export async function donateToRequest(
  id: string,
  donorName: string,
  donorEmail: string,
): Promise<boolean> {
  const requests = await getCollection();
  const result = await requests.updateOne(
    { _id: new ObjectId(id), status: "pending" },
    {
      $set: {
        status: "inprogress",
        donorName,
        donorEmail,
        updatedAt: new Date(),
      },
    },
  );
  return result.matchedCount > 0;
}

export async function deleteDonationRequest(id: string): Promise<boolean> {
  const requests = await getCollection();
  const result = await requests.deleteOne({ _id: new ObjectId(id) });
  return result.deletedCount > 0;
}
