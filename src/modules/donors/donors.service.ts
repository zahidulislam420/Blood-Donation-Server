import { Document } from "mongodb";
import { connectToDatabase } from "../../config/database";

export type DonorSearchFilters = {
  bloodGroup?: string;
  district?: string;
  upazila?: string;
};

type DonorDocument = Document & {
  name?: string;
  email?: string;
  avatar?: string | null;
  image?: string | null;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
};

const donorProjection = {
  _id: 0,
  name: 1,
  email: 1,
  avatar: 1,
  image: 1,
  bloodGroup: 1,
  district: 1,
  upazila: 1,
  createdAt: 1,
};

export async function searchDonors(filters: DonorSearchFilters) {
  const database = await connectToDatabase();
  const users = database.collection<DonorDocument>("user");
  const query = {
    role: "donor",
    status: "active",
    ...filters,
  };

  const [donors, total] = await Promise.all([
    users
      .find(query, { projection: donorProjection })
      .sort({ createdAt: -1, _id: -1 })
      .limit(50)
      .toArray(),
    users.countDocuments(query),
  ]);

  return {
    data: donors.map((donor) => ({
      name: donor.name,
      email: donor.email,
      avatar: donor.avatar ?? donor.image,
      bloodGroup: donor.bloodGroup,
      district: donor.district,
      upazila: donor.upazila,
    })),
    total,
  };
}
